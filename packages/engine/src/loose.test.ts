import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { dist, start, step, type Brain } from "./index";
import { play } from "./play";

const [a, b] = makeLeague();
function loose() {
  const g = start(a, b, "scope-26");
  while (g.phase === "faceoff") step(g);
  g.active = [[0, 1], []];
  g.last = 20;
  g.flight = "loose";
  Object.assign(g.puck, { owner: -1, x: 0, y: 32, vx: 0, vy: 0, z: 0, vz: 0 });
  return g;
}
const kinetic = (p: Pick<Brain, "vx" | "vy">) => p.vx ** 2 + p.vy ** 2;

it("keeps the opening scope-26 loose plays separated through a checkpoint", () => {
  const g = start(a, b, "scope-26");
  let n = 0,
    minimum = Infinity;
  for (let i = 0; i < 240; i++) {
    const moving = g.phase === "play" && g.puck.owner < 0;
    const resumed = moving ? JSON.parse(JSON.stringify(g)) : undefined;
    step(g);
    if (!moving || g.phase !== "play") continue;
    step(resumed);
    expect(resumed.puck).toEqual(g.puck);
    expect(resumed.players).toEqual(g.players);
    n++;
    const skaters = g.active
      .flat()
      .map((i) => g.players[i])
      .filter((p) => p.slot < 18);
    for (let j = 0; j < skaters.length; j++)
      for (let k = 0; k < j; k++) minimum = Math.min(minimum, dist(skaters[j], skaters[k]));
  }
  expect(n).toBeGreaterThan(10);
  expect(minimum).toBeGreaterThan(3);
});

it.each([1, -1])(
  "separates the original scope-26 slot convergence without adding energy, end %i",
  (d) => {
    const g = loose();
    // The corrected flight changes the result much earlier in this game.
    // Replay the actual incoming velocities and centers recorded at tick 160.
    g.tick = 160;
    const [A, B] = g.players;
    Object.assign(A, { x: -66.929057 * d, y: -6.384035, vx: -0.302165 * d, vy: 2.165132 });
    Object.assign(B, { x: -66.988383 * d, y: -6.278199, vx: -0.049479 * d, vy: 1.714349 });
    const before = kinetic(A) + kinetic(B),
      vx = A.vx + B.vx,
      vy = A.vy + B.vy;
    expect(dist(A, B)).toBeLessThan(0.13);
    play(g);
    expect(dist(A, B)).toBeCloseTo(3.2, 6);
    expect((A.x - B.x) * d).toBeGreaterThan(0);
    expect(kinetic(A) + kinetic(B)).toBeLessThanOrEqual(before);
    expect(A.vx + B.vx).toBeCloseTo(vx);
    expect(A.vy + B.vy).toBeCloseTo(vy);
    expect(g.penalties).toHaveLength(0);
    expect(g.puck.owner).toBe(-1);
  },
);

it("projects stationary ties out of the boards, leaving goalie control untouched", () => {
  const g = loose();
  g.active[0].push(18);
  const [A, B] = g.players;
  for (const p of [A, B]) Object.assign(p, { x: 98.99, y: 8, vx: 0, vy: 0 });
  g.puck.owner = g.last = 18;
  g.held = 0;
  const goalie = structuredClone(g.players[18]);
  play(g);
  expect(Math.max(A.x, B.x)).toBeLessThanOrEqual(99);
  expect(dist(A, B)).toBeGreaterThan(3);
  expect(kinetic(A) + kinetic(B)).toBe(0);
  expect(g.players[18]).toEqual(goalie);
  expect(g.puck.owner).toBe(18);
});

it.each([1, -1])("splits simultaneous bench exits during a carry, end %i", (d) => {
  const g = loose();
  // Recreate the coincident first stride of the two replacements in
  // clubs-1037, flip 1, tick 6297. Both skaters had the same next target.
  g.tick = 6297;
  g.period = d === 1 ? 1 : 2;
  g.active = [[0, 6, 7, 18], []];
  g.held = 0;
  g.puck.owner = g.last = 0;
  Object.assign(g.players[0], { x: 0, y: 0, vx: 1, vy: -2 });
  const A = g.players[6],
    B = g.players[7];
  for (const p of [A, B]) Object.assign(p, { x: -17.042 * d, y: -39.546, vx: 4.8 * d, vy: 2.3 });
  const before = kinetic(A) + kinetic(B),
    goalie = structuredClone(g.players[18]),
    saved = JSON.parse(JSON.stringify(g));
  play(g);
  play(saved);
  expect(saved.players).toEqual(g.players);
  expect(saved.puck).toEqual(g.puck);
  expect(dist(A, B)).toBeCloseTo(3.2, 6);
  expect((A.x - B.x) * d).toBeLessThan(0);
  expect(A.y).toBe(-39.546);
  expect(B.y).toBe(A.y);
  expect(kinetic(A) + kinetic(B)).toBeLessThanOrEqual(before);
  expect(g.players[18]).toEqual(goalie);
  expect(g.puck).toMatchObject({ owner: 0, x: 1.35 * d, vx: 1, vy: -2 });
});

it.each([1, -1])("slides around a pinned carrier at a rounded corner, end %i", (d) => {
  const g = loose();
  g.period = d === 1 ? 1 : 2;
  g.held = 0;
  g.puck.owner = g.last = 0;
  const radius = 26.7,
    x = (72 + radius * Math.SQRT1_2) * d,
    y = -(14.5 + radius * Math.SQRT1_2);
  const [A, B] = g.players;
  for (const p of [A, B]) Object.assign(p, { x, y, vx: 0, vy: 0 });
  Object.assign(g.puck, { x, y });
  const control = structuredClone(g);
  control.active[0] = [0];
  play(control);
  play(g);
  expect(A).toEqual(control.players[0]);
  expect(g.puck).toEqual(control.puck);
  expect(dist(A, B)).toBeGreaterThan(3);
  expect((B.x - A.x) * d).toBeGreaterThan(0);
  expect(Math.hypot(Math.abs(B.x) - 72, Math.abs(B.y) - 14.5)).toBeCloseTo(radius, 6);
  expect(kinetic(A) + kinetic(B)).toBe(0);
});

it("preserves the new carrier and takeaway when contact returns before the next pair", () => {
  const g = loose();
  g.active = [[0], [20, 21, 22]];
  g.tick = 16;
  g.held = 7;
  g.puck.owner = g.last = 0;
  Object.assign(g.players[0], { x: 0, y: 0, vx: 0, vy: 0 });
  Object.assign(g.players[20], { x: 4, y: 0, vx: 0, vy: 0 });
  Object.assign(g.players[21], { x: 4, y: 0, vx: 2, vy: 0 });
  Object.assign(g.players[22], { x: 12, y: 3, vx: 0, vy: 0 });
  const control = structuredClone(g);
  control.active[1] = [20];
  play(control);
  play(g);
  expect(g.events.at(-1)).toMatchObject({ kind: "takeaway", player: 20 });
  expect(g.events).toEqual(control.events);
  expect(g.stats).toEqual(control.stats);
  expect(g.players[20]).toEqual(control.players[20]);
  expect(g.puck).toEqual(control.puck);
  expect(g.puck.owner).toBe(20);
  for (const i of [0, 20]) expect(dist(g.players[i], g.players[21])).toBeGreaterThanOrEqual(1.6);
});

it.each([1, -1])("clears the missed receiver on the first scope-26 corner bounce, end %i", (d) => {
  const g = loose();
  // Recreate the boundary of ticks 114 and 115 with no one close to the puck.
  g.tick = 115;
  g.flight = "pass";
  g.intended = 32;
  g.lastPass = 108;
  g.loose = 6;
  g.releasePoint = { x: -1.549772 * d, y: -1.477822 };
  Object.assign(g.puck, {
    x: 83.690419 * d,
    y: -25.63592,
    vx: 67.109076 * d,
    vy: -19.019521,
    vz: 0.149593,
  });
  const speed = kinetic(g.puck);
  play(g);
  expect(g.events.at(-1)?.kind).toBe("boards");
  expect(g.puck.vx * d).toBeLessThan(0);
  expect(kinetic(g.puck)).toBeLessThan(speed);
  expect(g.flight).toBe("loose");
  expect(g.intended).toBe(-1);
  expect(g.last).toBe(20);
  expect(g.lastPass).toBe(0);
  expect(g.releasePoint).toBeUndefined();
  Object.assign(g.players[0], { x: g.puck.x, y: g.puck.y });
  play(g);
  expect(g.puck.owner).toBe(0);
  expect(g.stats[0].takeaways).toBe(0);
  expect(g.events.at(-1)?.kind).toBe("carry");
});
it.each([1, -1])("deflects a slow pass off either post without generating speed, side %i", (s) => {
  const g = loose();
  g.flight = "pass";
  g.intended = 32;
  g.releasePoint = { x: 80, y: 3 * s };
  Object.assign(g.puck, { x: 89.1, y: 3.05 * s, vx: 2, vy: 0 });
  play(g);
  expect(g.events.at(-1)?.kind).toBe("post");
  expect(g.flight).toBe("loose");
  expect(g.intended).toBe(-1);
  expect(g.puck.vx).toBeLessThan(0);
  expect(g.puck.vy * s).toBeGreaterThan(0);
  expect(kinetic(g.puck)).toBeLessThan(4);
});
