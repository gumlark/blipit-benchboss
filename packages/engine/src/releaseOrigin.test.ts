import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { dir, info, roll, start, step } from "./index";
import { play } from "./play";

const [away, home] = makeLeague();

// Isolate the release on either end of the ice. No collision or teammate
// contact can move the carrier between stick positioning and the decision.
function chip(period: number, from: number) {
  const game = start(away, home, "release-review");
  while (game.phase === "faceoff") step(game);
  game.period = period;
  const sign = dir(game, 0);
  game.active = [[0], []];
  game.held = 24;
  game.last = 0;
  game.coaches[0].breakout = "Chip";
  while (roll(game, 64) >= 0.52) game.tick++;
  Object.assign(game.players[0], { x: sign * from, y: 6, vx: 0, vy: 0 });
  Object.assign(game.puck, { x: sign * from, y: 6, owner: 0, z: 0 });
  return game;
}

it.each([1, 2])("uses the blade to judge a dump at center in period %i", (period) => {
  for (const from of [-2, -1]) {
    const g = chip(period, from);
    const d = dir(g, 0);
    play(g);
    const p = g.puck;
    expect(g.flight).toBe("dump");
    expect(p.x).toBeCloseTo((from + 1.35) * d);
    expect(p.y).toBeCloseTo(6 + (info(g, 0).hand === "L" ? -1 : 1) * 1.4 * d);
    expect(g.releasePoint).toEqual({ x: p.x, y: p.y });
    expect(g.icing).toBe(from === -2 ? 0 : -1);
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(82);
    expect(p.y + ((98 * d - p.x) / p.vx) * p.vy).toBeCloseTo(27);
  }
});

it("distinguishes carrying the puck over the blue line from dumping it in", () => {
  for (const from of [23, 24]) {
    const g = chip(1, from);
    g.active[0].push(1);
    Object.assign(g.players[1], { x: 44, y: -18 });
    play(g);
    if (from === 24) {
      expect(g.events.at(-1)?.text).toMatch(/Offside/);
      expect(g.releaseAt).not.toBe(g.tick);
    } else {
      expect(g.flight).toBe("dump");
      expect(g.offside).toBe(-1);
      play(g);
      expect(g.offside).toBe(0);
      expect(g.events.at(-1)?.kind).toBe("delayed");
    }
  }
});

it("knocks a checked player's puck forward without triggering the pass swing", () => {
  const g = chip(1, 0);
  g.tick = 11;
  g.active[1].push(20);
  Object.assign(g.players[0], { action: "glide", vx: 9 });
  Object.assign(g.players[20], { x: -3.1, y: 6, vx: 11, vy: 0 });
  play(g);
  expect(g.events.at(-1)).toMatchObject({ kind: "hit", player: 20, other: 0 });
  expect(g.players[20].action).toBe("check");
  expect(g.players[0].action).toBe("glide");
  expect(g.flight).toBe("loose");
  expect(g.puck).toMatchObject({ owner: -1, vx: 17, vy: 0 });
  expect(g.puck.x).toBeCloseTo(1.35);
});

it.each([
  ["goalie8", 41, "pad", "freeze"],
  ["goalie14", 37, "stick", "rebound"],
  ["goalie72", 24, "glove", "freeze"],
] as const)(
  "keeps %s passes and shots on the blade through a checkpoint",
  (seed, tick, piece, response) => {
    const g = start(away, home, seed);
    while (g.tick < tick) {
      step(g);
      if (g.releaseAt !== g.tick || (g.flight !== "shot" && g.flight !== "pass")) continue;
      const p = g.puck;
      const carrier = g.players[g.last];
      expect(g.releasePoint).toEqual({ x: p.x, y: p.y });
      expect(Math.hypot(p.x - carrier.x, p.y - carrier.y)).toBeGreaterThan(1);
      const resumed = JSON.parse(JSON.stringify(g));
      while (resumed.tick < tick) step(resumed);
      expect(resumed.saveContact).toMatchObject({ tick, response, goalie: 38 });
    }
    expect(g.saveContact).toMatchObject({ tick, response, goalie: 38 });
    expect(g.players[38].trace).toContain(piece);
  },
);
