import { describe, expect, it } from "vitest";
import { SKATER_HEIGHT, buildSkater } from "./body";

describe("skater", () => {
  it("stands a person's height, not a diagram", () => {
    expect(SKATER_HEIGHT).toBeGreaterThan(1.7);
    expect(SKATER_HEIGHT).toBeLessThan(2.05);
  });

  it("has two striding legs and a stick, goalie included", () => {
    for (const role of ["skater", "goalie"] as const) {
      const person = buildSkater("#3ec6ff", role);
      expect((person.userData.legs as unknown[]).length).toBe(2);
      expect(person.userData.stick).toBeTruthy();
    }
  });
});
