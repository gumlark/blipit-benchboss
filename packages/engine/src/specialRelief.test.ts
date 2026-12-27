import { describe, expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { assess, coach, start, step } from "./index";
import { skate, units } from "./brains";

const [away, home] = makeLeague();
const named = [3, 4, 14, 15];
const relief = [0, 1, 12, 13];

// A mixed group is still on the ice when slot 6 is called for a minor.
// The named killers keep 3 and 4. The relief group keeps 12 and 13.
function penaltyKill(shifts: number[]) {
  const g = start(away, home, "special-relief");
  g.tick = 1400;
  g.teams[0].units.pk = [...named];
  g.active[0] = [3, 4, 12, 13, 6, g.coaches[0].goalie];
  shifts.forEach((ticks, index) => (g.players[g.active[0][index]].shift = ticks));
  assess(g, 6, "Minor", "Hooking");
  return g;
}

describe("special teams relief", () => {
  it("enables the tie break for new games and preserves the saved rules on a restart", () => {
    const seed = "stored-relief-policy";
    const fresh = start(away, home, seed);
    expect(fresh.rules.reliefTiebreak).toBe(true);
    const original = { version: 1, periodSeconds: 600, otSeconds: 180, playoff: false } as const;
    const replay = start(away, home, seed, original);
    expect(replay.rules).toStrictEqual(original);
    expect(replay.rules).not.toHaveProperty("reliefTiebreak");
    for (const reliefTiebreak of [true, false]) {
      const saved = { ...original, reliefTiebreak };
      expect(start(away, home, seed, saved).rules).toStrictEqual(saved);
    }
  });

  it.each([
    { shifts: [1170, 0, 450, 450], expected: named },
    { shifts: [450, 450, 1170, 0], expected: relief },
  ])("puts the count of overdue skaters first for $shifts", ({ shifts, expected }) => {
    const g = penaltyKill(shifts);
    units(g, 0, true);
    expect(g.active[0]).toEqual([...expected, g.coaches[0].goalie]);
  });

  it("compares total excess time even if the winning unit has the longest single shift", () => {
    const g = penaltyKill([700, 690, 825, 450]);
    const legacy = structuredClone(g);
    delete legacy.rules.reliefTiebreak;
    units(g, 0, true);
    units(legacy, 0, true);
    expect(g.active[0]).toEqual([...relief, g.coaches[0].goalie]);
    expect(legacy.active[0]).toEqual([...named, legacy.coaches[0].goalie]);
  });

  it("keeps the planned unit on an exact tie, including a scheduled relief rotation", () => {
    const g = penaltyKill([520, 600, 570, 550]);
    const rotation = structuredClone(g);
    units(g, 0, true);
    expect(g.active[0]).toEqual([...named, g.coaches[0].goalie]);

    rotation.active[0] = rotation.active[0].filter((i) => i !== 6);
    rotation.alternate = [false, false];
    expect(coach(rotation, 0, { line: 0, pair: 0 })).toBe(true);
    units(rotation, 0, true);
    expect(rotation.active[0]).toEqual([...relief, rotation.coaches[0].goalie]);
    expect([rotation.line[0], rotation.pair[0]]).toEqual([0, 0]);
  });

  it("respects a protected icing draw even with tired penalty killers", () => {
    const g = penaltyKill([900, 790, 475, 460]);
    g.active[0] = g.active[0].filter((i) => i !== 6);
    const before = g.active[0].slice();
    g.icing = 0;
    units(g, 0, true);
    units(g, 0, true);
    expect(g.active[0]).toEqual(before);
    expect(g.events.some((e) => e.kind === "change")).toBe(false);
  });

  it("relieves Rios at the first whistle in clubs-45203, flip 1, preserving older games", () => {
    const [home, away] = makeLeague("clubs-45203", 2, "Mix", 80);
    const g = start(away, home, "realism-45203");
    const oldRules = { ...g.rules };
    delete oldRules.reliefTiebreak;
    const legacy = start(away, home, g.seed, oldRules);
    for (const world of [g, legacy]) {
      // The corrected release path changes earlier passes. Restore the
      // actual short-handed draw and workloads from the original tick.
      world.tick = 5122;
      world.wait = 5;
      world.clock = 205.4;
      world.spot = { x: 69, y: -22 };
      world.active = [
        [15, 7, 6, 14, 18, 8],
        [33, 35, 32, 37, 29, 38],
      ];
      world.line = [2, 0];
      world.pair = [1, 0];
      world.strength = [5, 4];
      world.penalties = [
        {
          i: 33,
          side: 1,
          kind: "Minor",
          reason: "Hooking",
          remaining: 120,
          offset: false,
          queued: false,
          assessedAt: 5119,
        },
      ];
      world.players[35].energy = 0.1;
      world.players[35].shift = 979;
      world.players[32].shift = 468;
      world.stats[35].toi = 426.8;
      expect(world.penalties.map((p) => p.i)).toEqual([33]);
      expect([35, 32].map((i) => world.players[i].shift / 5)).toEqual([195.8, 93.6]);
      step(world);
    }
    expect(g.active[1]).toEqual([20, 21, 32, 22, 38]);
    expect(legacy.active[1]).toEqual([23, 24, 34, 35, 38]);
    while (g.tick < 5128) step(g);
    expect(g.players[35].shift).toBe(0);
    expect(g.players[35].energy).toBeGreaterThan(0.1);
    expect(g.stats[35].toi).toBe(426.8);
    while (legacy.tick < 5128) step(legacy);
    // Isolate the uninterrupted shift from unrelated new whistles.
    while (legacy.tick < 5418) {
      legacy.tick++;
      units(legacy, 1);
      skate(legacy);
    }
    expect(legacy.players[35].shift / 5).toBe(254);
    expect(legacy.stats[35].toi).toBe(485);
  });
});
