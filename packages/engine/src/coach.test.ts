import { describe, expect, it } from "vitest";
import { nightPlan, shouldPull } from "./coach";

describe("coach", () => {
  it("changes twice a period and repeats for the same seed", () => {
    const plan = nightPlan(42);
    expect(plan.changes).toHaveLength(6);
    expect(nightPlan(42)).toEqual(plan);
  });

  it("pulls the goalie only when the third is closing and the club is down one", () => {
    expect(shouldPull(3, 70, 2, 3)).toBe(true);
    expect(shouldPull(3, 70, 2, 4)).toBe(false);
    expect(shouldPull(2, 40, 1, 2)).toBe(false);
    expect(shouldPull(3, 4, 1, 2)).toBe(false);
  });
});
