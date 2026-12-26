import { it, expect } from "vitest";
import { makeLeague } from "@blipit/league";
import { start, step, bench, coach } from "./index";
const [a, b] = makeLeague();
function game() {
  const g = start(a, b, "timeout", { managed: 0 });
  step(g);
  g.period = 3;
  g.score = [0, 1];
  g.prompt = "";
  g.asked = -500;
  g.phase = "faceoff";
  return g;
}
it("opens the third period with coaching strategy and preserves the only timeout for tired players", () => {
  const g = game();
  g.clock = g.rules.periodSeconds;
  bench(g);
  expect(g.prompt).toBe("Opening strategy");
  g.prompt = "";
  g.asked = -500;
  g.clock = 278;
  const tired = g.players[g.active[0][0]];
  tired.energy = 0.42;
  bench(g);
  expect(g.prompt).toBe("Timeout");
  expect(coach(g, 0, { timeout: true })).toBe(true);
  expect(tired.energy).toBeCloseTo(0.87);
  expect(coach(g, 0, { timeout: true })).toBe(false);
});
it("does not offer a timeout to an icing team, rested unit or during a break", () => {
  for (const patch of [{ icing: 0 }, { phase: "intermission" as const }, {}]) {
    const g = game();
    g.clock = 282;
    if (Object.keys(patch).length) g.players[g.active[0][0]].energy = 0.3;
    Object.assign(g, patch);
    bench(g);
    expect(g.prompt).not.toBe("Timeout");
  }
});
