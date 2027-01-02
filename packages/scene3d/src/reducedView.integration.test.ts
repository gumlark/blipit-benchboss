import { expect, it } from "vitest";
import { Mesh, Object3D, PerspectiveCamera, Vector3 } from "three";
import { frame, start, step, type Frame } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { CameraDirector, CharacterRig, selectCamera } from "@blipit/sports-core/stage";
import { actorView } from "./cameras";
import { coverage, resetShot } from "./coverage";
import { hockeyCameras, type Eyes } from "./director";
import { handCam, visorPosition } from "./firstPerson";
import { skating } from "./skate";
import { reducedView } from "./reducedView";

const teams = makeLeague();
const selected = actorView(teams, 0, 0);
function scene(tick: number, x: number, patch: Partial<Frame> = {}): Frame {
  return {
    phase: "play",
    period: 1,
    clock: 1200 - tick / 5,
    score: [0, 0],
    event: "",
    tick,
    puck: { x: 37 - x, y: 12, z: 0, owner: -1, vx: -20, vy: 0, vz: 0 },
    players: [{ x, y: 0, vx: 15, vy: 2, i: 0, side: 0, slot: 0, action: "skate" }],
    ...patch,
  };
}
function rig() {
  const camera = new PerspectiveCamera(54, 16 / 9, 0.08, 600);
  const view = reducedView(hockeyCameras(teams));
  const target = new EventTarget() as HTMLCanvasElement;
  target.removeAttribute = () => {};
  const director = new CameraDirector(camera, target, view.adapter, () => {});
  const hands = handCam();
  const sweater = new Mesh();
  const model = { head: new Object3D(), root: new Object3D() };
  model.root.add(sweater, model.head);
  sweater.geometry.setDrawRange(0, 240);
  let last: Frame | undefined;
  return (f: Frame, station = selected, reduced = true, replay = false) => {
    const eyes = new Map<number, Eyes>();
    for (const player of f.players)
      eyes.set(player.i, { player, center: new Vector3(player.x, 5.18, player.y) });
    const reset = !last || resetShot(last, f);
    const cut = view.prepare(station, reduced, replay, last ?? f, f, reset);
    last = f;
    const id = director.show(station, f, eyes, cut || reset, 0.05);
    if (id === undefined) throw Error("The selected eye camera lost its subject");
    const person = eyes.get(id)!;
    const attached = view.attached(id, person);
    hands();
    expect(sweater.geometry.drawRange).toEqual({ start: 0, count: 240 });
    expect(model.head.visible).toBe(true);
    if (attached) hands(model, person.player);
    return {
      id,
      attached,
      gear:
        model.root.visible &&
        !model.head.visible &&
        sweater.visible &&
        sweater.geometry.drawRange.start === 0 &&
        sweater.geometry.drawRange.count === 240,
      pose: [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov],
    };
  };
}

it("tracks the visor in rink coordinates as the goalie drops into the butterfly", () => {
  const skater = new CharacterRig();
  const root = new Object3D();
  root.position.set(86, 0, -2);
  root.rotation.y = -Math.PI / 2;
  root.scale.setScalar(1 / 0.3048);
  root.add(skater.root);
  const head = skater.bone("head");
  const eye = (butterfly: number) => {
    skater.apply(
      skating({
        t: 0,
        pace: 0,
        yaw: 0,
        edge: 0,
        aim: 0,
        swing: 0,
        goalie: true,
        official: false,
        hand: "R",
        butterfly,
        check: 0,
      }).body,
    );
    const center = visorPosition(head);
    const joint = head.getWorldPosition(new Vector3());
    expect(center.x).toBeLessThan(joint.x - 0.25);
    expect(center.distanceTo(joint)).toBeGreaterThan(0.3);
    expect(center.distanceTo(joint)).toBeLessThan(0.45);
    return center;
  };
  const ready = eye(0);
  expect(eye(1).y).toBeLessThan(ready.y - 0.65);
});

it("holds the eye, direction and lens throughout a live play and restores the moving athlete", () => {
  const show = rig();
  const begin = show(scene(6, -32));
  expect(begin).toMatchObject({ attached: true, gear: true, id: 0 });
  for (let i = 1; i < 15; i++) {
    const live = show(scene(6 + i, -32 + i * 3));
    expect(live.pose).toEqual(begin.pose);
    expect(live).toMatchObject({ attached: false, gear: false, id: 0 });
  }
  const moving = show(scene(21, 14), selected, false);
  expect(moving.pose).not.toEqual(begin.pose);
  expect(moving).toMatchObject({ attached: true, gear: true });
  const next = show(scene(22, 17), selected, false);
  expect(next.pose).not.toEqual(moving.pose);
  const paused = show(scene(22, 17));
  expect(paused.pose).toEqual(next.pose);
  expect(show(scene(23, 21)).pose).toEqual(paused.pose);
});

it("cuts on actual line-up, period, replay seek and new attempt boundaries only", () => {
  const show = rig();
  const first = show(scene(19, -50));
  expect(show(scene(20, -44, { phase: "faceoff", wait: 8 })).pose).toEqual(first.pose);
  const lineup = show(scene(24, 26, { phase: "faceoff", wait: 4 }));
  expect(lineup.pose[0]).toBe(26);
  expect(show(scene(28, 27, { event: "faceoff" })).pose).toEqual(lineup.pose);
  expect(show(scene(29, -34, { period: 2 })).pose[0]).toBe(-34);
  const approach = {
    kind: "shootout" as const,
    stage: "setup" as const,
    shooter: 0,
    goalie: 38,
    started: 30,
    round: 1,
  };
  const stage = (tick: number, x: number, started: number) =>
    scene(tick, x, { period: 2, approach: { ...approach, started } });
  const attempt = show(stage(30, 0, 30));
  expect(attempt.pose[0]).toBe(0);
  expect(show(stage(31, 4, 30)).pose).toEqual(attempt.pose);
  expect(show(stage(32, -8, 32)).pose[0]).toBe(-8);
  expect(show(stage(33, 9, 32), selected, true, true).pose[0]).toBe(9);
  expect(show(stage(34, 14, 32), selected, true, true).pose[0]).toBe(9);
  expect(show(stage(36, 23, 32), selected, true, true).pose[0]).toBe(23);
  expect(show(stage(34, 14, 32), selected, true, true).pose[0]).toBe(14);
  expect(show(stage(35, 16, 32)).pose[0]).toBe(16);
  expect(show(scene(58, 39)).pose[0]).toBe(39);
});

it("recognizes a skipped line-up, a new wearer and a deliberate station change", () => {
  const show = rig();
  const person = (tick: number, i: number, x: number) =>
    scene(tick, 0, {
      players: [{ x, y: 0, vx: 0, vy: 0, i, slot: i, side: 0, action: "track" }],
    });
  show(scene(5, 0));
  expect(show(scene(10, 4, { event: "faceoff" })).pose[0]).toBe(4);
  expect(show({ ...scene(10, 4, { event: "faceoff" }), puck: scene(10, 80).puck }).pose).toEqual(
    show(scene(11, 6)).pose,
  );
  expect(show(person(12, 18, -88), "Away goalie").pose[0]).toBe(-88);
  expect(show(person(13, 18, -84), "Away goalie").pose[0]).toBe(-88);
  expect(show(person(14, 18, -82), actorView(teams, 0, 18)).pose[0]).toBe(-82);
  expect(show(person(15, 18, -80), "Away goalie").pose[0]).toBe(-80);
  expect(show(person(16, 19, -87), "Away goalie").pose[0]).toBe(-87);
  expect(show(person(17, 40, 7), "Referee")).toMatchObject({ id: 40, gear: false });
  expect(show(person(18, 40, 17), "Referee").pose[0]).toBe(7);
});

it("keeps a live hockey sequence moving under the stationary camera", () => {
  const g = start(teams[0], teams[1], "winter0");
  while (g.phase !== "play") step(g);
  const first = frame(g);
  const forward = first.players.find((p) => p.side === 0 && p.slot < 12)!;
  const name = actorView(teams, 0, forward.slot);
  const show = rig();
  const still = show(first, name);
  let detached = 0;
  for (let i = 0; i < 10; i++) {
    step(g);
    const f = frame(g);
    const before = structuredClone(f);
    const live = show(f, name);
    expect(f).toEqual(before);
    expect(live.pose).toEqual(still.pose);
    if (!live.attached && !live.gear) detached++;
  }
  expect(g.clock).toBeLessThan(first.clock);
  expect(detached).toBeGreaterThan(0);
});

it("leaves automatic Wide, the selected seat and Free under their own controls", () => {
  const source = hockeyCameras(teams);
  const view = reducedView(source);
  const f = scene(6, 12);
  for (const name of ["Director", "Seat · goal", "Free"]) {
    const station = coverage(f, name, true, "Rinkside", 1);
    expect(station).toBe(name === "Director" ? "Wide" : name);
    expect(view.prepare(name, true, true, scene(2, 0), f, false)).toBe(false);
    expect(selectCamera(view.adapter, station, f, new Map(), 1, 0)).toEqual(
      selectCamera(source, station, f, new Map(), 1, 0),
    );
  }
});
