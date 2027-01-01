import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { dir, eventHash, info, roll, start, step } from "./index";
import { units } from "./brains";
import { playableByKeeper } from "./goalie";
import { play } from "./play";

function crease() {
  const [a, b] = makeLeague("crease", 2);
  a.starter = 18;
  const g = start(a, b, "crease");
  while (g.phase === "faceoff") step(g);
  const keeper = g.players[18];
  Object.assign(keeper, { x: -86, y: 0, vx: 0, vy: 0, next: 0 });
  const player = info(g, 18);
  Object.assign(g.puck, { x: -96, y: 7, vx: 0, vy: 0, z: 0, vz: 0, owner: -1 });
  g.flight = "loose";
  g.last = 20;
  return { g, keeper, player };
}

it("counts an on-target shot beyond the far pad as a goal", () => {
  const { g, keeper } = crease();
  keeper.y = 3;
  g.flight = "shot";
  g.shotBy = 20;
  g.releasePoint = { x: -80, y: -2.35 };
  Object.assign(g.puck, { ...g.releasePoint, z: 0.72, vx: -78 });
  play(g);
  expect(g.saveContact).toBeUndefined();
  expect(g.stats[18].saves).toBe(0);
  expect(g.stats[18].against).toBe(1);
  expect(g.stats[20].shots).toBe(1);
  expect(g.stats[20].goals).toBe(1);
  expect(g.events.find((e) => e.kind === "goal")?.x).toBe(-89.125);
});

it("allows one deflection when two forwards are in reach during several flight substeps", () => {
  const { g } = crease();
  g.flight = "shot";
  g.shotBy = 20;
  g.shotQuality = 0.05;
  g.touches = [20];
  g.releasePoint = { x: -64, y: 0 };
  Object.assign(g.puck, { ...g.releasePoint, z: 0.4, vx: -72 });
  Object.assign(g.players[21], { x: -66, y: 0 });
  Object.assign(g.players[22], { x: -68, y: 0 });
  while (g.tick < 1000 && (roll(g, 90, 21) > 0.37 || roll(g, 90, 22) > 0.37)) g.tick++;
  expect(g.tick).toBeLessThan(1000);
  play(g);
  expect(g.events.filter((e) => e.kind === "tip")).toHaveLength(1);
  expect(g.shotBy).toBe(21);
  expect(g.shotQuality).toBeCloseTo(0.15);
  expect(Math.abs(g.puck.vx)).toBeLessThan(70);
});

it("skates around the post to trap a playable puck and returns to the crease after a legal release", () => {
  const { g, keeper } = crease();
  const seen = new Set<string>();
  let control = false;
  for (let t = 0; t < 20; t++) {
    step(g);
    seen.add(keeper.intent);
    if (g.puck.owner === 18) {
      control = true;
      expect(playableByKeeper(g.puck, dir(g, 0))).toBe(true);
    }
    expect(keeper.x < -88 && keeper.x > -94.5 && Math.abs(keeper.y) < 4).toBe(false);
  }
  expect(control).toBe(true);
  expect(seen).toContain("collect puck");
  expect(seen).toContain("trap puck");
  expect(g.events.some((e) => e.player === 18 && (e.kind === "pass" || e.kind === "dump"))).toBe(
    true,
  );
  expect(keeper.x).toBeGreaterThan(-89);
});

it.each([0, 1] as const)("resolves the earlier block before a tip on either side (%i)", (s) => {
  const { g } = crease();
  const d = dir(g, s);
  const shooter = 20 * s,
    tip = shooter + 1,
    block = 20 * (1 - s) + 1;
  g.flight = "shot";
  g.shotBy = g.last = shooter;
  g.touches = [shooter];
  g.releasePoint = { x: 64 * d, y: 0 };
  Object.assign(g.puck, { ...g.releasePoint, z: 0.4, vx: 72 * d });
  Object.assign(g.players[tip], { x: 67.2 * d, y: 0 });
  Object.assign(g.players[block], { x: 64.45 * d, y: 0 });
  while (g.tick < 1000 && (roll(g, 90, tip) > 0.37 || roll(g, 90, block) > 0.37)) g.tick++;
  expect(g.tick).toBeLessThan(1000);
  play(g);
  expect(g.events.filter((e) => e.kind === "tip")).toHaveLength(0);
  expect(g.stats[block].blocks).toBe(1);
  expect(g.flight).toBe("loose");
});

it.each([false, true])("flags a rim for potential icing unless shorthanded (%s)", (short) => {
  const { g } = crease();
  if (short) g.strength[0] = 4;
  g.puck.owner = g.last = 18;
  g.held = 3;
  g.active[0] = [18];
  play(g);
  expect(g.flight).toBe("dump");
  expect(g.icing).toBe(short ? -1 : 0);
});

it("keeps the goalie on the ice until an outlet has been released and honors a delayed call", () => {
  const { g, keeper } = crease();
  g.coaches[0].pull = true;
  g.puck.owner = 18;
  g.last = 18;
  g.held = 3;
  units(g, 0);
  expect(keeper.replacement).toBeUndefined();
  play(g);
  expect(g.puck.owner).toBe(-1);
  units(g, 0);
  expect(keeper.replacement).toBeDefined();
  const next = crease();
  Object.assign(next.keeper, { x: -94, y: 7, intent: "collect puck" });
  next.g.delayed = {
    side: 0,
    i: 12,
    kind: "Minor",
    reason: "Tripping",
    remaining: 120,
    offset: false,
    queued: false,
  };
  play(next.g);
  expect(next.g.phase).toBe("faceoff");
  expect(next.g.puck.owner).toBe(-1);
  expect(next.g.penalties[0].i).toBe(12);
});

it("credits the keeper's on-target clearance from the original realism-1363 flight", () => {
  const [a, b] = makeLeague("clubs-1363", 2, "Mix", 80);
  const g = start(a, b, "realism-1363");
  // One tick before this rink-length rim reached the other crease.
  g.phase = "play";
  g.tick = 129;
  g.active = [[18], [38]];
  g.last = 38;
  g.flight = "dump";
  g.icing = 1;
  Object.assign(g.players[18], { x: -84, y: 1.5 });
  Object.assign(g.puck, { x: -86.89047, y: 2.75808, vx: -36.44516, vy: -9.93271, vz: 0.23935 });
  const resumed = JSON.parse(JSON.stringify(g));
  for (const game of [g, resumed]) {
    play(game);
    expect(game.stats[38].shots).toBe(1);
    expect(game.shots).toEqual([0, 1]);
  }
  expect(resumed.stats).toEqual(g.stats);
  expect(eventHash(resumed)).toEqual(eventHash(g));
});
