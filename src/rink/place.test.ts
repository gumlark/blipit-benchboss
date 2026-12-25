import { describe, expect, it } from "vitest";
import { paceMs, placeOf } from "./place";

describe("pace", () => {
  it("holds a goal longer than a hit, long enough to read", () => {
    expect(paceMs("goal")).toBeGreaterThan(paceMs("shot-on-goal"));
    expect(paceMs("shot-on-goal")).toBeGreaterThan(paceMs("hit"));
    expect(paceMs("hit")).toBeGreaterThanOrEqual(900);
  });
});

describe("placeOf", () => {
  it("drops the puck at center to start a period", () => {
    expect(placeOf({ k: "period-start" }, 0)).toEqual({ x: 0, y: 0 });
  });

  it("sends an away shot toward the home net", () => {
    const spot = placeOf({ k: "shot-on-goal", side: "away" }, 3);
    expect(spot.x).toBeLessThan(-70);
  });
});
