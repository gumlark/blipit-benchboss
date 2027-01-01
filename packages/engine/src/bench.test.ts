import { it, expect } from "vitest";
import { makeLeague } from "@blipit/league";
import { start } from "./base";
import { applyInput, coach, setManager, bench } from "./rules";
import type { Coach, Game } from "./types";

const [away, home] = makeLeague("bench");
function fresh() {
  const g = start(away, home, "bench", { managed: 0 });
  g.tick = 500;
  g.asked = 0;
  return g;
}
it("rejects malformed commands without recording or applying any fields", () => {
  const g = fresh();
  const before = structuredClone(g);
  for (const patch of [
    { unknown: 1 },
    { goalie: 17 },
    { line: 4 },
    { pair: 3 },
    { forecheck: 4 },
    { breakout: "Pass" },
    { strategy: "Wait" },
    { special: "None" },
    { pull: 1 },
    { match: 0 },
    { timeout: 1 },
    { risk: NaN },
    { pressure: -1 },
    { risk: 101 },
    { order: null },
    { order: [0, 1, 1] },
    { order: [0, 1] },
    { order: [0, 1, -1] },
    { order: [0, 1, 18] },
    { order: [0, 1, 2.1] },
  ]) {
    expect(coach(g, 0, patch as Partial<Coach>)).toBe(false);
  }
  expect(g).toEqual(before);
});
it("rejects nonhuman or stale replay commands and preserves the live pull in overtime", () => {
  const g = fresh();
  expect(applyInput(g, { side: 0, tick: g.tick, source: "auto", patch: { line: 1 } })).toBe(false);
  expect(applyInput(g, { side: 1, tick: g.tick - 1, source: "human", patch: { line: 1 } })).toBe(
    false,
  );
  expect(setManager(g, 0)).toBe(false);
  expect(setManager(g, 2)).toBe(false);
  expect(g.commands).toEqual([]);
  g.period = 4;
  g.phase = "play";
  g.coaches[0].pull = true;
  expect(coach(g, 0, { pull: false })).toBe(false);
  g.phase = "faceoff";
  expect(coach(g, 0, { pull: false })).toBe(true);
  g.phase = "final";
  expect(coach(g, 0, { pair: 1 })).toBe(false);
  expect(setManager(g, 1)).toBe(false);
});
it.each([
  ["play", 5, 5, ""],
  ["shootout", 5, 5, "Shootout order"],
  ["faceoff", 3, 5, "Penalty kill"],
  ["faceoff", 5, 3, "Power play"],
  ["faceoff", 5, 5, "Match lines"],
] as const)("offers the right prompt in %s at %i to %i", (phase, visitors, hosts, expected) => {
  const g = fresh();
  g.phase = phase;
  g.clock = 200;
  g.strength = [visitors, hosts];
  bench(g);
  expect(g.prompt).toBe(expected);
  expect(g.asked).toBe(expected ? 500 : 0);
});
it("offers a timeout only on a legal stoppage with a tired skater and sufficient time", () => {
  const g = fresh();
  g.period = 3;
  g.clock = 200;
  g.score = [0, 1];
  g.active[0] = [0, 18];
  g.players[0].energy = 0.4;
  for (const [patch, want] of [
    [{ icing: 0 }, "Match lines"],
    [{ icing: -1 }, "Timeout"],
    [{ clock: 40 }, "Extra attacker"],
  ] as const) {
    const test: Game = { ...structuredClone(g), ...patch };
    bench(test);
    expect(test.prompt).toBe(want);
  }
});
it("changes an AI starter only on a stoppage after five conceded goals", () => {
  const g = fresh();
  const starter = g.coaches[1].goalie;
  g.stats[20 + starter].against = 6;
  g.stats[20 + starter].saves = 1;
  g.phase = "play";
  bench(g);
  expect(g.coaches[1].goalie).toBe(starter);
  g.phase = "faceoff";
  bench(g);
  expect(g.coaches[1].goalie).toBe(starter === 18 ? 19 : 18);
  expect(g.commands.at(-1)).toMatchObject({ source: "auto", side: 1 });
});
