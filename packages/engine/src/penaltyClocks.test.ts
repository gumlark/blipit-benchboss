import { it, expect } from "vitest";
import { makeLeague } from "@blipit/league";
import { start, assess, runPenalties, powerGoal, manpower } from "./index";
// Fresh initial state for each rule. No clock advancement or simulated play.
const [a, b] = makeLeague();
const match = () => start(a, b, "spark", { periodSeconds: 100, otSeconds: 30 });
it("double, major, queued and misconduct clocks release in order", () => {
  const g = match();
  assess(g, 0, "Double", "High stick");
  assess(g, 1, "Major", "Boarding");
  assess(g, 2, "Minor", "Trip");
  assess(g, 4, "Misconduct", "Dissent");
  expect(g.strength).toEqual([3, 5]);
  expect(g.penalties[2].queued).toBe(true);
  expect(powerGoal(g, 0)).toBe(false);
  powerGoal(g, 1);
  expect(g.penalties[0].remaining).toBe(120);
  powerGoal(g, 1);
  expect(g.penalties[1].queued).toBe(false);
  powerGoal(g, 1);
  expect(powerGoal(g, 1)).toBe(false);
  expect(g.strength).toEqual([4, 5]);
});
it("regular overtime carry and restoration at whistle", () => {
  const g = match();
  assess(g, 0, "Minor", "Hook");
  g.period = 4;
  manpower(g, true);
  expect(g.strength).toEqual([3, 4]);
  g.penalties[0].remaining = 0.2;
  runPenalties(g);
  expect(g.strength).toEqual([4, 4]);
  manpower(g, true);
  expect(g.strength).toEqual([3, 3]);
});
