import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { box, dir, eventHash, info, roll, side, simulate, start, step } from "./index";
import { lane, skate, units } from "./brains";
import { keeperCanTrap, outlet, playableByKeeper, retrieval, saveResponse } from "./goalie";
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

it("uses the puck position at each painted trapezoid and never plays past center", () => {
  for (const d of [-1, 1]) {
    expect(playableByKeeper({ x: -89 * d, y: 30 }, d)).toBe(true);
    expect(playableByKeeper({ x: -94.5 * d, y: 12.5 }, d)).toBe(true);
    expect(playableByKeeper({ x: -94.5 * d, y: -12.51 }, d)).toBe(false);
    expect(playableByKeeper({ x: -99 * d, y: 13.6 }, d)).toBe(true);
    expect(playableByKeeper({ x: -90 * d, y: 12 }, d)).toBe(false);
    expect(playableByKeeper({ x: 1 * d, y: 0 }, d)).toBe(false);
  }
});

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

it("uses the incoming contact for catches even if projected goal-line y crosses the body", () => {
  const { g, keeper, player } = crease();
  player.hand = "R";
  const rebounds = (y: number) => {
    let count = 0;
    for (g.tick = 1; g.tick <= 200; g.tick++) {
      Object.assign(g.puck, { x: -89.125, y: -y, z: 0.35 });
      const touch = { x: -85.5, y, z: 2.1 };
      if (saveResponse(g, keeper, false, touch) === "rebound") {
        count++;
        expect(g.puck).toMatchObject(touch);
        expect(g.puck.vy * y).toBeGreaterThan(0);
      }
      expect(keeper.trace).toContain(y > 0 ? "glove" : "blocker");
    }
    return count;
  };
  expect(rebounds(1.6)).toBeLessThan(rebounds(-1.6));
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

it("declines a contested puck, an icing, a shot, an illegal corner and a touch through the mesh", () => {
  const { g, keeper } = crease();
  Object.assign(g.players[20], { x: -95, y: 7 });
  expect(retrieval(g, keeper, 0.8)).toBeUndefined();
  Object.assign(g.players[20], { x: 0, y: 0 });
  Object.assign(keeper, { x: -95, y: 7, intent: "collect puck" });
  expect(keeperCanTrap(g, keeper)).toBe(true);
  g.icing = 1;
  expect(keeperCanTrap(g, keeper)).toBe(false);
  expect(retrieval(g, keeper, 0.8)).toBeUndefined();
  g.icing = -1;
  g.flight = "shot";
  expect(keeperCanTrap(g, keeper)).toBe(false);
  g.flight = "loose";
  g.puck.y = 13;
  keeper.y = 13;
  expect(keeperCanTrap(g, keeper)).toBe(false);
  Object.assign(keeper, { x: -87.7, y: 1 });
  Object.assign(g.puck, { x: -89.5, y: 2 });
  expect(keeperCanTrap(g, keeper)).toBe(false);
});

it("takes a short breakout, stretches to a wing, and banks a puck with no safe outlet", () => {
  const { g, keeper, player } = crease();
  Object.assign(player, { hand: "L", passing: 90 });
  Object.assign(g.puck, { owner: 18, x: -85, y: 0 });
  g.held = 3;
  for (const i of g.active[0])
    if (i !== 18) Object.assign(g.players[i], { x: 0, y: 0, vx: 0, vy: 0 });
  for (const i of g.active[1]) Object.assign(g.players[i], { x: 28, y: 0 });
  Object.assign(g.players[12], { x: -69, y: 7 });
  Object.assign(g.players[0], { x: -17, y: 10 });
  const first = outlet(g, keeper, lane)!;
  expect(first.receiver).toBe(12);
  expect(keeper.trace).toContain("short outlet");
  player.passing = 32;
  expect(outlet(g, keeper, lane)!.speed).toBeLessThan(first.speed);
  g.coaches[0].breakout = "Stretch";
  expect(outlet(g, keeper, lane)!.receiver).toBe(0);
  expect(keeper.trace).toContain("stretch outlet");
  Object.assign(g.puck, { x: -96, y: -6 });
  expect(outlet(g, keeper, lane)!.receiver).toBe(-1);
  expect(keeper.trace).toContain("rim");
});

it("reads traffic and glove side, controlling more rebounds with better defense", () => {
  const run = (defense: number, hand: "L" | "R", crowded: boolean, screen: boolean) => {
    const { g, keeper, player } = crease();
    Object.assign(player, { hand, defense });
    if (crowded) Object.assign(g.players[20], { x: -81, y: 1 });
    const tally = { freeze: 0, outlet: 0, rebound: 0 };
    for (let i = 0; i < 120; i++) {
      g.tick = 40 + i;
      Object.assign(g.puck, { x: -89, y: 1.8 });
      tally[saveResponse(g, keeper, screen)]++;
    }
    return tally;
  };
  const high = run(90, "R", false, false);
  expect(high.outlet).toBeGreaterThan(0);
  expect(run(90, "R", true, false).outlet).toBe(0);
  expect(run(90, "R", false, true).rebound).toBeGreaterThan(high.rebound);
  expect(run(32, "R", false, false).rebound).toBeGreaterThan(high.rebound);
  expect(run(90, "L", false, false).rebound).toBeGreaterThan(high.rebound);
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

it("applies edge skill and stamina to goalie movement", () => {
  const move = (skill: number) => {
    const { g, keeper, player } = crease();
    player.skating = skill;
    player.stamina = skill;
    keeper.target = { x: -86, y: 5.8 };
    keeper.next = g.tick + 3;
    skate(g);
    return keeper;
  };
  const high = move(90),
    low = move(32);
  expect(high.vy).toBeGreaterThan(low.vy);
  expect(high.energy).toBeGreaterThan(low.energy);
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

// Retain the original regulation clocks and seeds from the overtime and
// shootout regressions even as different saves change their endings. Restoring
// missed shots' travel time moved three behind-net collections to the reverse
// fixtures. Keep their original venues in the live-save checks below.
const reverseVenue = new Set(["realism-54", "rush-0", "realism-122", "realism-1363"]);
it.each([
  "rush-44",
  "rush-87",
  "rush-15",
  "rush-0",
  "realism-959",
  "realism-54",
  "realism-114",
  "realism-122",
  "realism-1363",
])("resumes %s from live goalie control behind the net through the full-length final", (seed) => {
  const [a, b] = seed.startsWith("rush-")
    ? makeLeague()
    : makeLeague(seed.replace("realism", "clubs"), 2, "Mix", 80);
  const g = reverseVenue.has(seed) ? start(b, a, seed) : start(a, b, seed);
  const behind = () => g.puck.owner % 20 >= 18 && g.puck.x * dir(g, side(g.puck.owner)) < -89;
  while (g.phase !== "final" && g.tick < 22000 && !behind()) step(g);
  expect(behind()).toBe(true);
  const resumed = simulate(JSON.parse(JSON.stringify(g)));
  simulate(g);
  expect(g.phase).toBe("final");
  expect(eventHash(resumed)).toBe(eventHash(g));
  expect(box(resumed)).toEqual(box(g));
  expect(g.stats.reduce((n, s) => n + s.shots, 0)).toBe(g.shots[0] + g.shots[1]);
});

// The earlier penalty shot, shootout and goal-line clearance seeds no
// longer produce a behind-goal release after spacing and gap changes.
it.each([
  "rush-0",
  "realism-122",
  "realism-1363",
  "rush-31",
  "rush-3",
  "rush-361",
  "rush-94",
  "rush-8",
  "rush-627",
  "realism-16",
  "realism-19",
])("resumes the historical %s full game on a live save", (seed) => {
  const [a, b] = seed.startsWith("realism-")
    ? makeLeague(seed.replace("realism", "clubs"), 2, "Mix", 80)
    : makeLeague();
  const g = start(a, b, seed);
  while (!g.saveContact && g.phase !== "final" && g.tick < 22000) step(g);
  expect(g.saveContact).toBeDefined();
  const resumed = simulate(JSON.parse(JSON.stringify(g)));
  simulate(g);
  expect(g.phase).toBe("final");
  expect(eventHash(resumed)).toBe(eventHash(g));
  expect(box(resumed)).toEqual(box(g));
});
