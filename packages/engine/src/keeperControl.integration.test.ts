import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { box, eventHash, simulate, start, step, dir, side } from "./index";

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
