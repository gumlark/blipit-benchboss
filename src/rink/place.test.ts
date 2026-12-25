import { describe, expect, it } from "vitest";
import { paceMs, placeOf } from "./place";

describe("pace", () => {
  it("holds a goal longer than a hit, long enough to read", () => {
    expect(paceMs("goal")).toBeGreaterThanOrEqual(11000);
    expect(paceMs("shot-on-goal")).toBeGreaterThanOrEqual(9000);
    expect(paceMs("hit")).toBeGreaterThanOrEqual(7000);
    expect(paceMs("team-intro")).toBeGreaterThan(paceMs("goal"));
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
