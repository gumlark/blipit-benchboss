import { followThrough, type Stroke } from "./followThrough";
import * as React from "react";
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry, Vector3 } from "three";
import type { Team } from "@blipit/league";
import type { Frame } from "@blipit/engine";
import { stageDetail, type Quality } from "@blipit/sports-core/quality";
import { artwork, CameraDirector, Faces, Venue, type Vec3 } from "@blipit/sports-core/stage";
import { arenaLighting, type Lighting } from "./lighting";
import { coverage, cameraEnd, resetShot } from "./coverage";
import { puckModel, puckRestHeight } from "./puckModel";
import { puckDrop } from "./puckDrop";
import { goalPuck, heldByGoalie } from "./goalPuck";
import { iceEffects } from "./iceEffects";
import { skaterHeel } from "./bladeContact";
import { athlete } from "./kit";
import { keeperRead } from "./athlete/goalie";
import { benchStaff } from "./benchStaff";
import { board } from "./screen";
import { handCam, visorPosition } from "./firstPerson";
import { limit } from "./skate";
import { exchange, official, called, penaltyBox } from "./crew";
import { rink } from "./rink";
import { hockeyCameras, sample, type Eyes } from "./director";
import { reducedView } from "./reducedView";
import { changedLineup, warmupLens, type Lens, type WarmupShot } from "./warmupLens";

type Props = {
  frame: Frame;
  replayStation?: string;
  still?: Lens;
  warmup?: WarmupShot;
  teams: readonly Team[];
  camera: string;
  quality: Quality;
  lighting?: Lighting;
  reduced: boolean;
  onError: (message: string) => void;
  onGoalLine?: (sample: Frame) => void;
};
import { orient, benchPlaces, onBench, strideState } from "./motion";
import { followOfficial, officialPerson } from "./crew";

function broadcast(stage: Venue, preferences: () => Props) {
  const { scene, camera, canvas } = stage;
  const initial = preferences();
  const { teams } = initial;
  const crowd = rink(scene, teams, stage.invalidate);
  const lights = arenaLighting(scene, crowd.crowd);
  const scoreboard = board(scene, teams);
  const hands = handCam();
  if (!camera.parent) scene.add(camera);
  const faces = new Faces();
  const staff = benchStaff(teams, faces, stage.invalidate);
  scene.add(staff.group);
  let end = cameraEnd(0, initial.frame.puck.x);
  const view = reducedView(hockeyCameras(teams, () => end));
  const lens = warmupLens();
  const director = new CameraDirector(camera, canvas, view.adapter, stage.invalidate);
  const group = new Group();
  const { puck, updatePuck } = puckModel();
  const ring = new Mesh(
    new RingGeometry(0.57, 0.81, 32),
    new MeshBasicMaterial({ color: 0x004b7a, transparent: true, opacity: 0.82, depthTest: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 4;
  const locator = new Mesh(
    new RingGeometry(0.67, 1, 24),
    new MeshBasicMaterial({
      color: 0x00618d,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.94,
    }),
  );
  const border = new Mesh(
    new RingGeometry(1, 1.22, 24),
    new MeshBasicMaterial({
      color: 0xf0feff,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.89,
    }),
  );
  locator.add(border);
  locator.renderOrder = border.renderOrder = 6;
  group.add(puck, ring, locator);
  scene.add(group);
  const hockeyShadow = artwork(64, 64, (c) => {
    const radial = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    radial.addColorStop(0, "#06193475");
    radial.addColorStop(0.63, "#1225423b");
    radial.addColorStop(1, "#112a4200");
    c.fillStyle = radial;
    c.fillRect(0, 0, 64, 64);
  });
  const shadow = new MeshBasicMaterial({ map: hockeyShadow, transparent: true, depthWrite: false });
  const effects = iceEffects(scene, shadow);
  function cast(i: number) {
    const side = i >= 20 && i < 40 ? 1 : 0,
      team = teams[side],
      p = i >= 40 ? officialPerson(i, team.players[0]) : team.players[i % 20];
    const model = athlete(team, p, side === 0, faces, stage.invalidate, i >= 40, false, i >= 42);
    const shade = new Mesh(new PlaneGeometry(5.2, 3.5), shadow);
    shade.rotation.x = -Math.PI / 2;
    scene.add(model.root, shade);
    return {
      ...model,
      p,
      shade,
      ...strideState(i),
      stroke: undefined as Stroke | undefined,
      check: 0,
      bench: false,
      box: false,
    };
  }
  const impact = new Vector3();
  const places = new Map<number, number>();
  const crew = new Map<number, ReturnType<typeof official>>();
  let crossing: Frame | undefined;
  let sampled = initial.frame.tick;
  let slow = 0;
  const squad = new Map<number, ReturnType<typeof cast>>();
  const eyes = new Map<number, Eyes>();
  let previous = initial.frame,
    current = previous,
    stamp = 0,
    duration = 0,
    drawTick = -100,
    lastReplay: string | undefined,
    goalTick = -100,
    saveTick = -100,
    saveSide = 0,
    side = 0,
    idle = false,
    quality = "",
    mode = "",
    reduced = false;
  canvas.addEventListener("capture-frame", stage.invalidate);
  stage.start((now, dt, dirty) => {
    const options = preferences();
    const relit = lights(options.lighting);
    if (relit) canvas.dataset.lighting = options.lighting ?? "Evening";
    const next = options.frame;
    const lineup = changedLineup(current, next);
    const discontinuity = lineup || resetShot(current, next);
    const advanced = next.tick !== current.tick;
    const shot = lens.update(options, advanced, discontinuity);
    const reset = discontinuity || shot.handoff;
    const cut = view.prepare(
      options.camera,
      options.reduced,
      options.replayStation !== undefined,
      current,
      next,
      reset,
    );
    const jumped = reset || cut;
    const changed = lineup || advanced || shot.handoff;
    if (changed) {
      if (next.score.some((n, i) => n > current.score[i])) {
        crossing = next;
        side = next.score[0] > current.score[0] ? 0 : 1;
        goalTick = next.tick;
      }
      if ((next.event === "save" || next.saveContact?.tick === next.tick) && !jumped) {
        saveTick = next.tick;
        saveSide =
          next.saveContact?.tick === next.tick
            ? Number(next.saveContact.goalie >= 20)
            : (next.players.find((a) => a.action === "save")?.side ?? 0);
      }
      if (jumped) goalTick = saveTick = drawTick = -100;
      if (next.event === "faceoff" || (current.phase === "faceoff" && next.phase === "play"))
        drawTick = next.tick;
      previous = current;
      current = next;
      duration = jumped ? 0 : limit(stamp ? now - stamp : 140, 20, 225);
      stamp = now;
      idle = false;
    }
    if (
      idle &&
      !dirty &&
      !relit &&
      !shot.redraw &&
      options.camera === mode &&
      lastReplay === options.replayStation &&
      quality === options.quality &&
      reduced === options.reduced
    )
      return false;
    const level = stage.setQuality(options.quality);
    quality = options.quality;
    mode = options.camera;
    lastReplay = options.replayStation;
    reduced = options.reduced;
    const alpha = duration === 0 ? 1 : limit((now - stamp) / duration, 0, 1);
    const f = sample(previous, current, alpha);
    if (crossing && (jumped || f.tick >= crossing.tick)) {
      options.onGoalLine?.(crossing);
      crossing = undefined;
    }
    const drop = puckDrop(f, current.tick);
    idle = alpha === 1;
    const simdt = jumped ? 0 : limit((f.tick - sampled) / 5, 0, 0.45);
    sampled = f.tick;
    if (changed || !places.size) benchPlaces(f, places);
    const age = (f.tick - goalTick) / 5;
    const hot = age >= 0 && age < 4;
    const p = f.puck;
    staff.update(f);
    if (quality !== "Auto") slow = 0;
    else if (!idle && changed) slow = limit(slow + (dt > 0.086 ? 1 : -0.25), 0, 24);
    const detail = stageDetail(level, slow >= 8, mode.startsWith("Seat"), reduced);
    crowd.react(
      reduced ? 0 : f.tick / 5,
      reduced ? -1 : age,
      side,
      reduced ? -1 : (f.tick - saveTick) / 5,
      saveSide,
      reduced ? 0 : p.x / 100,
    );
    group.position.set(p.x, puckRestHeight + Math.max(0, p.z), p.y);
    ring.scale.setScalar(
      mode === "Wide" || mode === "Overhead" ? 2 : mode === "Director" ? 1.45 : 1.12,
    );
    ring.material.color.set(hot ? 0xdb402f : 0x004b7a);
    const station = coverage(f, mode, reduced, lastReplay, f.tick - drawTick);
    const resolve = view.adapter.subjects?.get(station);
    const viewer = typeof resolve === "function" ? resolve(f) : resolve;
    const active = new Map(f.players.map((a) => [a.i, a]));
    const duel = exchange(f);
    group.visible = !duel;
    eyes.clear();
    hands();
    effects.begin(changed ? previous : current, current, detail.effects && !jumped);
    for (let i = 0; i < 44; i++) {
      const fighter = i === duel?.a.i ? duel.a : i === duel?.b.i ? duel.b : undefined;
      const boxed = i < 40 && !active.has(i) ? penaltyBox(f, i) : undefined;
      const a =
        i >= 40
          ? followOfficial(crew, f, i, simdt, jumped, duel)
          : (fighter ?? active.get(i) ?? boxed ?? onBench(i, places.get(i) ?? 0));
      const isBench = a.action === "bench";
      const first = !squad.has(i);
      const model = squad.get(i) ?? cast(i);
      if (first) squad.set(i, model);

      const { root, shade } = model;
      const goalie = i < 40 && model.p.position === "G";
      const dropping = drop?.official === i;
      const snap =
        jumped ||
        first ||
        !!fighter ||
        isBench !== model.bench ||
        Boolean(boxed) !== model.box ||
        dropping;
      const save = goalie ? keeperRead(f, a, model.p.hand, model.height) : undefined;
      const lock =
        fighter && duel
          ? duel.yaw + (i === duel.a.i ? 0 : Math.PI)
          : save && save.drive > 0.12
            ? save.front
            : undefined;
      const bearing = orient(model, a, f, simdt, snap, lock);
      const moving = model.speed;
      root.position.set(a.x, 0, a.y);
      if (save) {
        const turn = save.front - model.yaw;
        model.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * save.drive;
      }
      if (dropping) model.yaw = 0;
      root.rotation.y = model.yaw;
      // Freeze the discarded kit at the initial face-to-face spacing on the ice.
      const turn = fighter && duel ? duel.turn : 0;
      const distance = fighter && duel ? duel.separation : 1.53;
      model.equipment.rotation.y = -turn;
      model.equipment.position
        .set(1.53 * Math.sin(turn), 0, distance - 1.53 * Math.cos(turn))
        .divideScalar(root.scale.x);
      root.visible =
        (!!fighter || !f.ejected?.includes(i)) && !(isBench && !boxed && !places.has(i));
      shade.visible = !isBench && root.visible;
      shade.position.set(a.x + 0.19, 0.025, a.y + 0.12);
      model.stick.group.visible = model.stick.blade.visible = !isBench && i < 40;
      model.bench = isBench;
      model.box = Boolean(boxed);
      if (!isBench || first || snap || (changed && (i + Math.floor(f.tick)) % 5 === 0)) {
        if (snap || p.owner === i || f.tick < (model.stroke?.tick ?? -1) - 1)
          model.stroke = undefined;
        if (snap) model.check = 0;
        if (changed && a.action === "check") model.check = 1;
        model.check = Math.max(0, model.check - simdt * 2);
        let blade: Vec3 | undefined;
        // sample() already interpolates the release frame from the carry.
        // Use that moving contact until the puck leaves, then keep its last
        // local offset while the hands continue independently of the puck.
        const releasing =
          !goalie &&
          !isBench &&
          i < 40 &&
          p.owner === -1 &&
          (a.action === "pass" || a.action === "shoot") &&
          (snap || previous.puck.owner === i || current.tick === previous.tick);
        if (releasing) {
          const dist = (Math.hypot(p.x - a.x, p.y - a.y) * 0.3048) / model.height;
          const heel = skaterHeel(
            model.p.hand,
            Math.sin(bearing) * dist,
            Math.cos(bearing) * dist,
            model.height,
          );
          model.stroke = { tick: current.tick, shot: a.action === "shoot", heel };
        }
        const release = followThrough(model.stroke, f.tick);
        if (p.owner === i) {
          const dist = (Math.hypot(p.x - a.x, p.y - a.y) * 0.3048) / model.height;
          const x = Math.sin(bearing) * dist,
            z = Math.cos(bearing) * dist;
          blade = goalie
            ? [
                limit(x + (model.p.hand === "L" ? 0.13 : -0.13), -1, 1),
                0.039,
                limit(z - 0.071, 0.28, 1.49),
              ]
            : skaterHeel(model.p.hand, x, z, model.height);
        }
        const hit = model.pose(
          {
            drop: dropping ? drop : undefined,
            faceoff:
              model.draw > 0.005 ? { weight: model.draw, depth: 0.6096 / model.height } : undefined,
            t: model.gait,
            seated: isBench,
            drive: model.drive,
            support: model.support,
            backward: model.backward,
            pace: limit(moving / 21, 0, 1),
            edge: model.edge,
            yaw: model.yaw,
            aim: isBench ? bearing * 0.57 : bearing,
            swing: release?.swing ?? 0,
            release,
            goalie,
            official: i >= 40,
            butterfly: save?.drop ?? 0,
            save,
            hand: model.p.hand,
            check: model.check,
            blade,
            pose: isBench,
            signal: called(f, i),
            fight: fighter ? duel?.t : undefined,
            defend: i === duel?.b.i,
          },
          simdt,
          snap,
        );
        if (hit && save?.contact) {
          // Contact modifies only the displayed puck. The recorded rebound
          // or outlet resumes from the same engine state on every replay.
          impact
            .fromArray(hit)
            .multiplyScalar(root.scale.x)
            .applyQuaternion(root.quaternion)
            .add(root.position);
          group.position.lerp(impact, save.contact);
        }
      }
      if (shade.visible)
        for (let i = 0; i < 2; i++) effects.foot(root, model.feet[i], model.footYaw[i]);
      const center =
        i === viewer && i < 40 && !isBench && !fighter
          ? visorPosition(model.head)
          : new Vector3(a.x, model.height * 5.18, a.y);
      eyes.set(i, { center, player: a });
    }
    const inNet = goalPuck(f, current.tick);
    if (inNet) group.position.set(inNet.x, inNet.y, inNet.z);
    if (drop) group.position.set(drop.x, drop.height, drop.z);
    puck.visible = !!drop || !heldByGoalie(f);
    effects.finish(f.tick, group.position);
    if (canvas.dataset.shot !== station) canvas.dataset.shot = station;
    const priorEnd = end;
    const keeperX = f.approach ? f.players.find((a) => a.i === f.approach?.goalie)?.x : undefined;
    end = cameraEnd(end, f.puck.x, jumped, keeperX);
    const switchEnd = end !== priorEnd && ["Goal line", "High slot", "Crease"].includes(station);
    const focus = director.show(station, f, eyes, jumped || switchEnd || shot.leavingStill, dt);
    const person = focus !== undefined ? eyes.get(focus) : undefined;
    const attached = focus !== undefined && person && view.attached(focus, person);
    const pov = attached ? squad.get(focus) : undefined;
    if (pov) hands(pov, person?.player);
    const looking = focus !== undefined || mode.startsWith("Seat");
    scoreboard(crossing ? previous : f, looking || mode === "Free");
    const crowded = f.players.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < 3 && a.i !== p.owner);
    const covered =
      station === "Penalty call" ||
      f.phase === "intermission" ||
      !!inNet ||
      !!drop ||
      f.approach?.stage === "save" ||
      (f.saveContact?.response === "freeze" && f.tick >= f.saveContact.tick);
    locator.visible = !covered && (looking || crowded || mode === "Wide" || mode === "Overhead");
    ring.visible = !covered && !locator.visible;
    const override = lens.sample(alpha);
    if (override) {
      const { eye, target, fov } = override;
      camera.position.set(...eye);
      camera.lookAt(...target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      locator.visible = ring.visible = false;
    }
    updatePuck(f, group.position, camera, canvas.clientHeight, reduced, !override && !covered);
    crowd.detail(detail.richCrowd, camera);
    if (locator.visible) {
      locator.material.color.set(hot ? 0xdb402f : 0x00618d);
      locator.quaternion.copy(camera.quaternion);
      const pixel =
        (2 * camera.position.distanceTo(group.position) * Math.tan((camera.fov * Math.PI) / 360)) /
        Math.max(180, canvas.clientHeight);
      locator.scale.setScalar(Math.max(0.31, pixel * 7.5));
    }
    return true;
  });
  return () => {
    canvas.removeEventListener("capture-frame", stage.invalidate);
    director.dispose();
    crowd.dispose();
    faces.dispose();
    stage.dispose();
  };
}
export function Arena(props: Props) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const settings = React.useRef(props);
  settings.current = props;
  const id = props.teams.map((t) => t.id + t.revision).join("|");
  React.useEffect(() => {
    const error = (message: string) => settings.current.onError(message);
    let stage: Venue | undefined;
    try {
      stage = new Venue(ref.current!, error);
      return broadcast(stage, () => settings.current);
    } catch (e) {
      stage?.dispose();
      error(String(e));
    }
  }, [id]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={"Rink · " + props.camera}
      style={{ display: "block", width: "100%", height: "100%", aspectRatio: "16/9" }}
    />
  );
}
