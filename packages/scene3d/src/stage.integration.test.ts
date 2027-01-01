import { expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "@blipit/engine";
import { FrameGovernor, jointsOf, selectCamera } from "@blipit/sports-core/stage";
import { frameShot, sample, hockeyCameras } from "./director";
import { skating } from "./skate";
import { exchange, official, called, penaltyBox } from "./crew";
import { rim } from "./rink";
import { cameraChoices, cameras, seats, namedView } from "./cameras";

it("uses the snapshot without changing live statistics or extending a jump", () => {
  const [away, home] = makeLeague();
  const g = start(away, home, "arena");
  step(g);
  const before = frame(g);
  step(g);
  const next = frame(g);
  next.puck.x = 2;
  const check = structuredClone(next);
  expect(sample(before, next, 0.5).puck.x).toEqual(1);
  expect(sample(before, { ...next, event: "faceoff" }, 0.5).puck.x).toEqual(2);
  expect(sample(next, before, 0.5)).toEqual(before);
  expect(next).toEqual(check);
  expect(cameraChoices([away, home])).toHaveLength(cameras.length + 40);
  const duplicate = cameraChoices([away, away]);
  expect(new Set(duplicate).size).toBe(duplicate.length);
  const adapter = hockeyCameras([away, away]);
  expect(adapter.subjects?.get(duplicate[cameras.length])).toBe(0);
  expect(adapter.subjects?.get(duplicate[cameras.length + 20])).toBe(20);
});
it("meets the corner curve and holds the puck in both phone and TV framings", () => {
  const points = [0, 0.13, 0.255, 0.31, 0.38, 0.45, 0.52, 0.66, 0.75, 0.8, 0.904, 0.958, 1];
  for (const t of points) {
    const [x, y] = rim(t);
    expect(Math.hypot(Math.max(0, Math.abs(x) - 72), Math.max(0, Math.abs(y) - 14.5))).toBeCloseTo(
      28,
    );
    for (const mode of [
      "Director",
      "Wide",
      "Overhead",
      "End zone",
      "High slot",
      "Goal line",
      "Rinkside",
      "Draw",
    ])
      for (const aspect of [0.55, 0.74, 1.78]) {
        const v = frameShot(
          mode,
          { x, y, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 },
          aspect,
          Math.min(1, Math.abs(x) / 80),
        );
        const camera = new PerspectiveCamera(v.fov, aspect, 1, 600);
        camera.position.set(...v.eye);
        camera.lookAt(...v.target);
        camera.updateMatrixWorld();
        const screen = new Vector3(x, 0.1, y).project(camera);
        expect(
          Math.max(Math.abs(screen.x), Math.abs(screen.y)),
          mode + " " + t + " " + aspect,
        ).toBeLessThan(1);
      }
  }
});
it("drives a left and right shot across the blade, glides, leans and spreads the goalie pads", () => {
  const stride = {
    t: 0,
    pace: 0.8,
    yaw: 0,
    edge: 0.6,
    aim: 0,
    swing: 0,
    goalie: false,
    official: false,
    butterfly: 0,
    check: 0,
    hand: "L" as const,
  };
  const a = skating(stride);
  const b = skating({ ...stride, hand: "R" });
  expect(a.toe[0]).toEqual(-b.toe[0]);
  expect(skating({ ...stride, swing: 1 }).toe[1]).toBeGreaterThan(a.toe[1]);
  const joints = jointsOf(a.body);
  expect(joints.calf_l[2]).toBeGreaterThan(joints.foot_l[2]);
  expect(joints.foot_r[1]).toBeCloseTo(0.16);
  const goalie = skating({ ...stride, goalie: true, butterfly: 1 });
  expect(goalie.body.footL[0]).toBeGreaterThan(a.body.footL[0]);
  expect(goalie.body.pelvis[1]).toBeLessThan(a.body.pelvis[1]);
});
it("reduces render resolution on a slow device and restores it if the cut does not help", () => {
  let resolution = 2;
  const speed = new FrameGovernor({ min: 0.5, max: 2 }, (r) => (resolution = r));
  for (let i = 0; i < 45; i++) speed.sample(0.07);
  expect(resolution).toBeLessThan(2);
  for (let i = 0; i < 45; i++) speed.sample(0.07);
  expect(resolution).toBe(2);
});

it("routes only the relevant linesperson or referee through each whistle gesture", () => {
  const [away, home] = makeLeague(),
    g = start(away, home, "crew");
  step(g);
  const f = frame(g);
  f.signal = "Icing · defending team cannot change";
  expect(called(f, 43)).toContain("Icing");
  expect(called(f, 40)).toBe("");
  f.signal = "Delayed · Hooking";
  expect(called(f, 40)).toContain("Hooking");
  expect(called(f, 43)).toBe("");
  const p = {
    t: 0,
    pace: 0,
    yaw: 0,
    edge: 0,
    aim: 0,
    swing: 0,
    goalie: false,
    official: true,
    butterfly: 0,
    check: 0,
    hand: "L" as const,
  };
  const raised = skating({ ...p, signal: called(f, 40) });
  expect(raised.body.handL[1]).toBeGreaterThan(1.95);
  const crossed = skating({ ...p, signal: "Interference" });
  expect(crossed.body.handL[0]).toBeLessThan(crossed.body.handR[0]);
});
it("animates the fight and approaching linesmen from snapshots while keeping the box and ejection separate", () => {
  const [away, home] = makeLeague(),
    g = start(away, home, "crew");
  step(g);
  const f = frame(g),
    [one, two] = g.active.map((u) => u[0]);
  f.fight = { a: one, b: two, until: f.tick + 20 };
  f.penalized = [one, one, two];
  f.ejected = [two];
  const first = exchange(f)!;
  const follow = { ...f, tick: f.tick + 16 };
  const late = exchange(follow)!;
  const a = official(f, 42, first),
    b = official(follow, 42, late);
  const gap = (v: typeof a) => Math.hypot(v.x - first.center.x, v.y - first.center.y);
  expect(gap(b)).toBeLessThan(gap(a));
  expect(first.a.x).not.toEqual(late.a.x);
  expect(exchange({ ...f, tick: f.fight.until })).toBeUndefined();
  expect(penaltyBox(f, two)).toBeUndefined();
  expect(penaltyBox(f, one)?.y).toBeGreaterThan(42.5);
  const p = {
    t: 0,
    pace: 0,
    yaw: 0,
    edge: 0,
    aim: 0,
    swing: 0,
    goalie: false,
    official: false,
    butterfly: 0,
    check: 0,
    hand: "R" as const,
  };
  const strike = skating({ ...p, fight: 1 }),
    settle = skating({ ...p, fight: 3.99 });
  expect(strike.body.handR[2]).toBeGreaterThan(settle.body.handR[2]);
  expect(strike.crown[1]).toBeLessThan(0.05);
});

it("offers distinct spectator tiers and all eight sections with a clear route to the puck", () => {
  expect(seats.size).toEqual(27);
  const places = new Set<string>();
  for (const [label, seat] of seats) {
    const shot = frameShot(label, { x: 3, y: -5, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 }, 1.78, 0);
    expect(shot.eye).toEqual([seat.x, seat.y, seat.z]);
    expect(shot.target).toEqual([3, 1, -5]);
    places.add(shot.eye.join(","));
  }
  expect(places.size).toEqual(seats.size);
});

it("keeps named eyes on their own player while a role follows the substitute and the director selects a fight", () => {
  const [away, home] = makeLeague(),
    g = start(away, home, "director");
  step(g);
  const f = frame(g),
    adapter = hockeyCameras([away, home]);
  const positions = new Map(
    g.players.map((player) => [player.i, { player, center: new Vector3(player.x, 5, player.y) }]),
  );
  const choose = (name: string) => selectCamera(adapter, name, f, positions, 16 / 9, 0);
  const passer = f.players[0];
  const release = { ...f, puck: { ...f.puck, x: passer.x, y: passer.y, vx: 0, vy: 47, owner: -1 } };
  const view = adapter.follow!(release, passer.i, positions.get(passer.i)!, 1.78);
  expect(view.target[2] - view.eye[2]).toBeCloseTo(5.5);
  const initial = f.players.find((a) => a.side === 1 && a.slot >= 18)!;
  const original = initial.i,
    sub = original === 38 ? 39 : 38;
  expect(choose("Home goalie")).toMatchObject({ kind: "subject", id: original });
  initial.i = sub;
  initial.slot = sub - 20;
  expect(choose("Home goalie")).toMatchObject({ kind: "subject", id: sub });
  expect(choose(namedView(home, original - 20))).toMatchObject({ kind: "subject", id: original });
  f.fight = { a: 0, b: 20, until: f.tick + 20 };
  expect(choose("Director")).toMatchObject({ kind: "insert", shot: { near: 0.4 } });
  expect(choose("Seat · center")).toMatchObject({ kind: "seat" });
  expect(choose("Wide")).toMatchObject({ kind: "fixed" });
  expect(choose(namedView(away, 0))).toMatchObject({ kind: "subject", id: 0 });
});
