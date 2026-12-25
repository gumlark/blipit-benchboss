import { describe, expect, it } from "vitest";
import { FACEOFFS, RINK } from "./markings";

describe("rink markings", () => {
  it("puts the blue lines 75 feet from the end boards", () => {
    expect(RINK.length / 2 - RINK.blue).toBe(75);
    expect(RINK.length / 2 - RINK.goalLine).toBe(11);
  });

  it("has a dot in each end and in the neutral zone", () => {
    expect(FACEOFFS.filter((dot) => Math.abs(dot.x) > RINK.blue)).toHaveLength(4);
    expect(FACEOFFS.filter((dot) => Math.abs(dot.x) < RINK.blue)).toHaveLength(4);
  });
});
