import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { box, eventHash, simulate, start, step } from "./index";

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
