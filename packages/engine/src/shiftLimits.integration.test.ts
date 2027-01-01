import { lineUp, drop, units } from "./brains";
import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { start, coach, step, assess } from "./index";
it.each([
  [93, 1, 15],
  [481, 0, 15],
  [881, 1, 23],
])("relieves the former four-minute shift in clubs-%i, flip %i, slot %i", (pair, flip, slot) => {
  const teams = makeLeague("clubs-" + pair, 2, "Mix", 80);
  const g = start(teams[flip], teams[1 - flip], "realism-" + pair);
  let longest = 0;
  while (g.phase !== "final" && g.tick < 26000) {
    step(g);
    longest = Math.max(longest, g.players[slot].shift);
  }
  expect(g.phase).toBe("final");
  expect(longest).toBeGreaterThan(0);
  expect(longest / 5).toBeLessThan(180);
});
it("relieves all three original overtime skaters in clubs-959 before 150 seconds", () => {
  const [away, home] = makeLeague("clubs-959", 2, "Mix", 80);
  // With continuous flight on misses the old 43 s setup changes lines early.
  // With cage rebounds, 62-second periods and an attacking home team
  // keep the trio under pressure for a long three-on-three shift.
  const g = start(away, home, "realism-959", { periodSeconds: 62 });
  coach(g, 1, { strategy: "Attack" });
  let peak = 0;
  const reachedBench = new Set<number>();
  while (g.phase !== "final" && g.tick < 22000) {
    step(g);
    if (g.period !== 4 || g.phase !== "play") continue;
    for (const i of [0, 1, 12]) {
      peak = Math.max(peak, g.players[i].shift);
      if (!g.active[0].includes(i)) reachedBench.add(i);
    }
  }
  expect(g.phase).toBe("final");
  expect(peak).toBeGreaterThan(450);
  expect(peak).toBeLessThan(750);
  expect(reachedBench).toEqual(new Set([0, 1, 12]));
});
it("does not churn special units across a fatigue threshold or abandon a puck carrier", () => {
  const [a, b] = makeLeague();
  const g = start(a, b, "read-the-ice");
  lineUp(g);
  drop(g);
  assess(g, 20, "Double", "High stick");
  lineUp(g);
  drop(g);
  const initial = g.stats.reduce((n, p) => n + p.shifts, 0);
  for (let i = 0; i < 60; i++) {
    g.players[0].energy = i % 2 === 0 ? 0.31 : 0.33;
    units(g, 0);
    units(g, 1);
  }
  expect(g.stats.reduce((n, p) => n + p.shifts, 0)).toBe(initial);
  let invalid = 0;
  for (let i = 0; i < 1150; i++) {
    step(g);
    if (g.phase !== "play") continue;
    for (const s of [0, 1] as const) {
      const players = g.active[s];
      if (
        new Set(players).size !== g.strength[s] + 1 ||
        players.some((i) => g.penalties.some((p) => p.i === i))
      )
        invalid++;
    }
    if (g.puck.owner >= 0 && !g.active[g.players[g.puck.owner].side].includes(g.puck.owner))
      invalid++;
  }
  expect(invalid).toBe(0);
});
