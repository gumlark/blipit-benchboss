import * as React from "react";
import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RingGeometry,
  Vector3,
} from "three";
import type { Team } from "@blipit/league";
import type { Actor, Frame } from "@blipit/engine";
import {
  artwork,
  CameraDirector,
  Faces,
  Venue,
  lightStage,
  type Vec3,
} from "@blipit/sports-core/stage";
import { athlete } from "./kit";
import { board } from "./screen";
import { handCam } from "./firstPerson";
import { limit } from "./skate";
import { exchange, official, called, penaltyBox } from "./crew";
import { rink } from "./rink";
import { hockeyCameras, sample, type Eyes } from "./director";

type Props = {
  frame: Frame;
  still?: { eye: Vec3; target: Vec3; fov: number };
  teams: readonly Team[];
  camera: string;
  quality: "Auto" | "High" | "Low";
  reduced: boolean;
  onError: (message: string) => void;
};
const end = (a: Actor, f: Frame) =>
  (a.side + (f.approach?.kind === "shootout" ? 1 : f.period)) % 2 ? 1 : -1;
const bench = (i: number): Actor => ({
  i,
  side: i >= 20 ? 1 : 0,
  slot: i % 20,
  action: "bench",
  x: (i >= 20 ? 18 : -18) + ((i % 10) - 4.5) * 2.94,
  y: -44.34 - Math.floor((i % 20) / 10) * 3.05,
  vx: 0,
  vy: 0,
});
const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const target = (body: Actor, f: Frame) => {
  const { puck: p } = f;
  const bearing = Math.atan2(p.x - body.x, p.y - body.y);
  if (body.slot >= 18 && body.i < 40 && body.action !== "bench") {
    const forward = (end(body, f) * Math.PI) / 2;
    return forward + limit(angle(bearing - forward), -1, 1);
  }
  if (body.i >= 40 || body.action === "bench") return bearing;
  const speed = Math.hypot(body.vx, body.vy);
  if (p.owner === body.i && Math.hypot(body.x - p.x, body.y - p.y) < 3) return bearing;
  if (body.action === "faceoff") return end(body, f) * Math.PI * 0.5;
  return speed < 1.5 ? bearing : Math.atan2(body.vx, body.vy);
};

function broadcast(stage: Venue, preferences: () => Props) {
  const { scene, camera, canvas } = stage;
  const initial = preferences();
  const { teams } = initial;
  const crowd = rink(scene, teams, stage.invalidate);
  const scoreboard = board(scene, teams);
  const hands = handCam(camera);
  if (!camera.parent) scene.add(camera);
  lightStage(scene);
  const faces = new Faces();
  const director = new CameraDirector(camera, canvas, hockeyCameras(teams), stage.invalidate);
  const group = new Group();
  const puck = new Mesh(
    new CylinderGeometry(0.22, 0.22, 0.126, 16),
    new MeshBasicMaterial({ color: 0x07111b }),
  );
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
  function cast(i: number) {
    const side = i >= 20 && i < 40 ? 1 : 0,
      team = teams[side],
      p = team.players[i % 20];
    const model = athlete(team, p, side === 0, faces, stage.invalidate, i >= 40, false, i >= 42);
    const shade = new Mesh(new PlaneGeometry(5.2, 3.5), shadow);
    shade.rotation.x = -Math.PI / 2;
    scene.add(model.root, shade);
    return {
      ...model,
      p,
      shade,
      gait: i * 1.43,
      yaw: 0,
      swing: 0,
      drop: 0,
      check: 0,
      bench: false,
      box: false,
    };
  }
  let slow = 0;
  const squad = new Map<number, ReturnType<typeof cast>>();
  const eyes = new Map<number, Eyes>();
  let previous = initial.frame,
    current = previous,
    stamp = 0,
    duration = 0,
    goalTick = -100,
    side = 0,
    idle = false,
    quality = "",
    mode = "",
    reduced = false;
  stage.start((now, dt, dirty) => {
    const options = preferences();
    const next = options.frame;
    const jumped =
      next.tick < current.tick || next.tick - current.tick > 8 || next.period !== current.period;
    const changed = next.tick !== current.tick;
    if (changed) {
      if (!jumped && next.score.some((n, i) => n > current.score[i])) {
        side = next.score[0] > current.score[0] ? 0 : 1;
        goalTick = next.tick;
      }
      if (jumped) goalTick = -100;
      previous = current;
      current = next;
      duration = jumped ? 0 : limit(stamp ? now - stamp : 140, 20, 225);
      stamp = now;
      idle = false;
    }
    if (
      idle &&
      !dirty &&
      options.camera === mode &&
      quality === options.quality &&
      reduced === options.reduced &&
      mode !== "Free"
    )
      return false;
    stage.setQuality(options.quality);
    quality = options.quality;
    mode = options.camera;
    reduced = options.reduced;
    const alpha = duration === 0 ? 1 : limit((now - stamp) / duration, 0, 1);
    const f = sample(previous, current, alpha);
    idle = alpha === 1;
    const simdt = duration
      ? limit((((dt * 1000) / duration) * (current.tick - previous.tick)) / 5, 0, 0.18)
      : 0;
    const age = (f.tick - goalTick) / 5;
    const hot = age >= 0 && age < 4;
    const p = f.puck;
    if (!idle && changed) slow = limit(slow + (dt > 0.086 ? 1 : -0.25), 0, 24);
    const simple = quality === "Low" || (quality === "Auto" && slow >= 8);
    crowd.detail(!simple || mode.startsWith("Seat"));
    crowd.react(reduced ? 0 : f.tick / 5, reduced ? -1 : age, side);
    group.position.set(p.x, 0.083 + Math.max(0, p.z), p.y);
    ring.scale.setScalar(
      mode === "Wide" || mode === "Overhead" ? 2 : mode === "Director" ? 1.45 : 1.12,
    );
    ring.material.color.set(hot ? 0xdb402f : 0x004b7a);
    const active = new Map(f.players.map((a) => [a.i, a]));
    const duel = exchange(f);
    group.visible = !duel;
    eyes.clear();
    for (let i = 0; i < 44; i++) {
      const fighter = i === duel?.a.i ? duel.a : i === duel?.b.i ? duel.b : undefined;
      const boxed = i < 40 && !active.has(i) ? penaltyBox(f, i) : undefined;
      const a = i >= 40 ? official(f, i, duel) : (fighter ?? active.get(i) ?? boxed ?? bench(i));
      const isBench = a.action === "bench";
      const first = !squad.has(i);
      const model = squad.get(i) ?? cast(i);
      if (first) squad.set(i, model);

      const { root, shade } = model;
      const goalie = i < 40 && model.p.position === "G";
      const face = fighter && duel ? duel.yaw + (i === duel.a.i ? 0 : Math.PI) : target(a, f),
        snap =
          jumped || first || !!fighter || isBench !== model.bench || Boolean(boxed) !== model.box;
      const change = angle(face - model.yaw);
      const moving = Math.hypot(a.vx, a.vy);
      model.yaw = snap ? face : model.yaw + change * Math.min(1, simdt * 11);
      root.position.set(a.x, 0, a.y);
      root.rotation.y = model.yaw;
      // Freeze the discarded kit at the initial face-to-face spacing on the ice.
      const turn = fighter && duel ? duel.turn : 0;
      const distance = fighter && duel ? duel.separation : 1.53;
      model.equipment.rotation.y = -turn;
      model.equipment.position
        .set(1.53 * Math.sin(turn), 0, distance - 1.53 * Math.cos(turn))
        .divideScalar(root.scale.x);
      root.visible =
        (!!fighter || !f.ejected?.includes(i)) &&
        !(isBench && !boxed && simple && !mode.startsWith("Seat") && i % 20 >= 10);
      shade.visible = !isBench && root.visible;
      shade.position.set(a.x + 0.19, 0.025, a.y + 0.12);
      model.stick.group.visible = model.stick.blade.visible = !isBench && i < 40;
      model.bench = isBench;
      model.box = Boolean(boxed);
      if (!isBench || first || snap) {
        model.gait += simdt * moving * 0.41;
        const bearing = angle(Math.atan2(p.x - a.x, p.y - a.y) - model.yaw);
        if (changed) {
          if (a.action === "pass" || a.action === "shoot")
            model.swing = a.action === "pass" ? 0.56 : 1;
          if (a.action === "check") model.check = 1;
          if (goalie && (a.action === "save" || Math.hypot(a.x - p.x, a.y - p.y) < 5))
            model.drop = 1;
        }
        model.swing = Math.max(0, model.swing - simdt * 2.1);
        model.check = Math.max(0, model.check - simdt * 2);
        model.drop = Math.max(0, model.drop - simdt * 0.96);
        let blade: Vec3 | undefined;
        if (p.owner === i) {
          const dist = (Math.hypot(p.x - a.x, p.y - a.y) * 0.3048) / model.height;
          const sign = model.p.hand === "L" ? 1 : -1;
          blade = [
            limit(Math.sin(bearing) * dist + sign * 0.13, -1, 1),
            0.039,
            limit(Math.cos(bearing) * dist - 0.071, 0.28, 1.49),
          ];
        }
        model.pose({
          t: i >= 40 ? f.tick * 1.1 : model.gait,
          pace: limit(moving / 21, 0, 1),
          edge: limit(change, -1, 1) * limit(moving / 18, 0, 1),
          yaw: model.yaw,
          aim: bearing,
          swing: model.swing,
          goalie,
          official: i >= 40,
          butterfly: model.drop,
          hand: model.p.hand,
          check: model.check,
          blade,
          pose: isBench,
          signal: called(f, i),
          fight: fighter ? duel?.t : undefined,
          defend: i === duel?.b.i,
        });
      }
      eyes.set(i, { center: new Vector3(a.x, model.height * 5.18, a.y), player: a });
    }
    const focus = director.show(
      reduced && mode === "Director" ? "Wide" : mode,
      f,
      eyes,
      jumped,
      dt,
    );
    const pov = focus !== undefined ? squad.get(focus) : undefined;
    if (pov) pov.root.visible = false;
    const looking = !!pov || mode.startsWith("Seat");
    scoreboard(f, looking || mode === "Free");
    const crowded = f.players.some((a) => Math.hypot(a.x - p.x, a.y - p.y) < 3 && a.i !== p.owner);
    locator.visible = looking || crowded || mode === "Wide" || mode === "Overhead";
    ring.visible = !locator.visible;
    if (options.still) {
      const { eye, target, fov } = options.still;
      camera.position.set(...eye);
      camera.lookAt(...target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      locator.visible = ring.visible = false;
    }
    if (locator.visible) {
      locator.material.color.set(hot ? 0xdb402f : 0x00618d);
      locator.quaternion.copy(camera.quaternion);
      const pixel =
        (2 * camera.position.distanceTo(group.position) * Math.tan((camera.fov * Math.PI) / 360)) /
        Math.max(180, canvas.clientHeight);
      locator.scale.setScalar(Math.max(0.31, pixel * 7.5));
    }
    hands(
      focus !== undefined ? eyes.get(focus)?.player : undefined,
      pov?.p,
      focus !== undefined ? teams[focus >= 20 ? 1 : 0] : undefined,
      reduced ? 0 : f.tick,
    );
    return true;
  });
  return () => {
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
