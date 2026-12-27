import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { start, step, type Puck } from "./index";
import { play } from "./play";

const [away, home] = makeLeague();
function flight(d: number, initial: Partial<Puck>) {
  const g = start(away, home, "probe");
  while (g.phase === "faceoff") step(g);
  if (d === -1) {
    g.period = 2;
    g.periods.push([0, 0]);
  }
  g.active = [[], []];
  g.flight = "shot";
  g.last = g.shotBy = g.loose = 0;
  g.icing = g.offside = -1;
  g.puck = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, ...initial };
  return g;
}

it.each([0, 9, 9.00001, 90])("keeps a flat puck on the ice at %f ft/s", (vx) => {
  const g = flight(1, { vx });
  play(g);
  expect(g.puck).toMatchObject({ z: 0, vz: 0 });
  expect(g.puck.x).toBeCloseTo(vx * 0.2, 10);
  expect(g.puck.vx).toBeCloseTo(vx * 0.984, 10);
});

it.each([1, -1])("samples the goal before the first bounce at end %i", (d) => {
  const g = flight(d, { x: d * 89, z: 0.1, vx: d * 8, vz: -1 });
  const saved = JSON.parse(JSON.stringify(g));
  play(g);
  play(saved);
  expect(saved.puck).toEqual(g.puck);
  expect(saved.goals).toEqual(g.goals);
  expect(g.score).toEqual([1, 0]);
  expect(g.puck.x).toBe(d * 89.125);
  // The goal plane is 1/64 s away. Impact with the ice is later, at 0.05376 s.
  expect(g.puck.z).toBeCloseTo(0.08046875, 10);
  expect(g.puck.vz).toBeCloseTo(-1.5, 10);
});

it.each([1, -1])("samples a genuine bounce before the goal at end %i", (d) => {
  // Dropping from 0.16 ft takes 0.1 s. The rebound starts at 3.2 * 0.23 ft/s.
  const g = flight(d, { x: d * 88.125, z: 0.16, vx: d * 8 });
  play(g);
  expect(g.score).toEqual([1, 0]);
  expect(g.puck.z).toBeCloseTo(0.736 * 0.025 - 16 * 0.025 ** 2, 10);
  expect(g.puck.vz).toBeCloseTo(0.736 - 32 * 0.025, 10);
});

it.each([1, -1])("uses the whole substep on both sides of a wide miss at end %i", (d) => {
  for (const x of [80.1249, 80.1251]) {
    const g = flight(d, { x: d * x, y: 8, vx: d * 90, vy: 3 });
    play(g);
    expect(g.puck.x).toBeCloseTo(d * (x + 18), 10);
    expect(g.puck.y).toBeCloseTo(8.6, 10);
    expect(g.puck.vx).toBeCloseTo(d * 88.56, 10);
    expect(g.puck.vy).toBeCloseTo(2.952, 10);
    expect(g.score).toEqual([0, 0]);
  }
});

it.each([1, -1])("continues above the bar after a high miss at end %i", (d) => {
  const g = flight(d, { x: d * 89, z: 5, vx: d * 8, vz: 1 });
  play(g);
  expect(g.puck.x).toBeCloseTo(d * 90.6, 10);
  expect(g.puck.z).toBeCloseTo(4.56, 10);
  expect(g.puck.vz).toBeCloseTo(-5.4, 10);
  expect(g.shots).toEqual([0, 0]);
});

it.each([1, -1])("lets successive bounces settle after a miss at end %i", (d) => {
  const g = flight(d, { x: d * 89, y: 8, z: 0.1, vx: d * 8, vz: -1 });
  g.flight = "rebound";
  play(g);
  expect(g.puck.x).toBeCloseTo(d * 90.6, 10);
  expect(g.puck).toMatchObject({ z: 0, vz: 0 });
});

it.each([1, -1])(
  "turns a wide pass away from either side mesh in the crossing substep at end %i",
  (d) => {
    for (const k of [1, -1]) {
      const g = flight(d, { x: d * 89, y: k * 3.3, vx: d * 8, vy: -k * 5 });
      g.flight = "pass";
      g.intended = 1;
      g.shotBy = -1;
      g.lastPass = g.tick;
      g.releasePoint = { x: g.puck.x, y: g.puck.y };
      const saved = JSON.parse(JSON.stringify(g));
      play(g);
      play(saved);
      expect(saved.puck).toEqual(g.puck);
      // Miss at 0.015625 s, then hit the side at 0.02 s with 0.18 s left.
      expect(g.puck.x).toBeCloseTo(d * 90.6, 10);
      expect(g.puck.y).toBeCloseTo(k * (3.2 + 0.18 * 5 * 0.45), 10);
      expect(g.puck.vy).toBeCloseTo(k * 5 * 0.45 * 0.984, 10);
      expect(g.flight).toBe("loose");
      expect(g.intended).toBe(-1);
      expect(g.lastPass).toBe(0);
      expect(g.releasePoint).toBeUndefined();
      expect(g.shots).toEqual([0, 0]);
      expect(g.phase).toBe("play");
    }
  },
);

it.each([1, -1])("lands a high miss on the roof after crossing at end %i", (d) => {
  const g = flight(d, { x: d * 89, z: 4.6, vx: d * 8, vz: -10 });
  play(g);
  const impact = Math.sqrt(100 + 64 * 0.6),
    left = 0.2 - (impact - 10) / 32;
  expect(g.puck.x).toBeCloseTo(d * 90.6, 10);
  expect(g.puck.y).toBe(0);
  expect(g.puck.z).toBeCloseTo(4 + impact * 0.45 * left - 16 * left ** 2, 10);
  expect(g.puck.vz).toBeCloseTo(impact * 0.45 - 32 * left, 10);
  expect(g.flight).toBe("loose");
  expect(g.shotBy).toBe(-1);
  expect(g.shots).toEqual([0, 0]);
});

it.each([1, -1])(
  "rebounds off the rear without moving sideways and clears the roof edge at end %i",
  (d) => {
    const g = flight(d, { x: d * 95, vx: -d * 8 });
    g.flight = "loose";
    g.shotBy = -1;
    play(g);
    expect(g.puck.x).toBeCloseTo(d * (94 + 0.075 * 8 * 0.45), 10);
    expect(g.puck.vx).toBeCloseTo(d * 8 * 0.45 * 0.984, 10);
    expect(g.puck.y).toBe(0);
    expect(g.shots).toEqual([0, 0]);
    const high = flight(d, { x: d * 93.75, z: 4.2, vx: d * 8, vz: -2 });
    play(high);
    expect(high.puck.x).toBeCloseTo(d * 95.35, 10);
    expect(high.puck.z).toBeCloseTo(3.16, 10);
    expect(high.puck.vz).toBeCloseTo(-8.4, 10);
  },
);
