import { it, expect } from "vitest";
import { Group, Mesh } from "three";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "@blipit/engine";
import { strideState, orient, benchPlaces, angle } from "./motion";
import { followOfficial, officialPerson, penaltyBox } from "./crew";
import { helmet } from "./athlete/helmet";
const [a, b] = makeLeague("feet");
const game = start(a, b, "feet");
for (let n = 0; n < 20; n++) step(game);
it("keeps the chest facing play on a backward cut and limits abrupt yaw", () => {
  const f = frame(game);
  const d = {
    ...f.players[0],
    i: 12,
    side: 0 as const,
    slot: 12,
    action: "skate",
    x: 20,
    y: 3,
    vx: -15,
    vy: 0,
  };
  f.puck = { ...f.puck, x: 51, y: 3, owner: 21 };
  const m = strideState(12);
  orient(m, d, f, 0.02, true);
  expect(m.backward).toBe(1);
  expect(Math.sin(m.yaw)).toBeCloseTo(1);
  const before = m.yaw;
  orient(m, { ...d, action: "change" }, f, 0.05, false);
  expect(Math.abs(angle(m.yaw - before))).toBeLessThan(0.29);
  const paused = { ...m };
  orient(m, d, f, 0, false);
  expect(m).toEqual(paused);
});
it("allocates seats without moving teammates or dressing ejected players", () => {
  const f = frame(game),
    seats = new Map<number, number>();
  benchPlaces(f, seats);
  const [id, n] = seats.entries().next().value!;
  const teammate = [...seats.keys()][1],
    old = seats.get(teammate);
  f.penalized = [id];
  benchPlaces(f, seats);
  expect(seats.has(id)).toBe(false);
  expect(seats.get(teammate)).toBe(old);
  expect(penaltyBox(f, id)?.y).toBe(47.3);
  f.ejected = [id];
  expect(penaltyBox(f, id)).toBeUndefined();
  f.penalized = f.ejected = [];
  benchPlaces(f, seats);
  expect(seats.get(id)).toBe(n);
});
it("gives the crew its own faces, bounds velocity and avoids hard snaps on zone entries", () => {
  const f = frame(game);
  f.players = [];
  const entries = new Map();
  const faces = new Set();
  for (let i = 40; i < 44; i++) {
    faces.add(officialPerson(i, a.players[0]).face);
    f.puck.x = 80;
    const before = followOfficial(entries, f, i, 0, true);
    f.puck.x = -80;
    const after = followOfficial(entries, f, i, 0.05, false);
    expect(Math.hypot(after.vx, after.vy)).toBeLessThanOrEqual(1.71);
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(0.1);
  }
  expect(faces.size).toBe(4);
});
it("builds one opaque helmet with an optional curved visor or a goalie cage", () => {
  for (const goalie of [false, true])
    for (const visor of [false, true]) {
      const g = new Group();
      helmet(g, { ...a.players[0], visor }, a.home, a.secondary, goalie, false, true);
      expect(g.children.length).toBe(visor && !goalie ? 2 : 1);
      expect(g.getObjectByName(goalie ? "Goalie mask" : "Hockey helmet")).toBeTruthy();
      for (const mesh of g.children as Mesh[]) {
        mesh.geometry.computeBoundingSphere();
        expect(mesh.geometry.boundingSphere!.radius).toBeLessThan(0.26);
        expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
      }
    }
});
