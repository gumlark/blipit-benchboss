import { describe, expect, it } from "vitest";
import { SKATER_HEIGHT } from "./body";

describe("skater", () => {
  it("stands a person's height, not a diagram", () => {
    expect(SKATER_HEIGHT).toBeGreaterThan(1.7);
    expect(SKATER_HEIGHT).toBeLessThan(2.05);
  });
});
