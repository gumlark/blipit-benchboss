import { expect, it } from "vitest";
import { playableByKeeper } from "./goalie";

it("uses the puck position at each painted trapezoid and never plays past center", () => {
  for (const d of [-1, 1]) {
    expect(playableByKeeper({ x: -89 * d, y: 30 }, d)).toBe(true);
    expect(playableByKeeper({ x: -94.5 * d, y: 12.5 }, d)).toBe(true);
    expect(playableByKeeper({ x: -94.5 * d, y: -12.51 }, d)).toBe(false);
    expect(playableByKeeper({ x: -99 * d, y: 13.6 }, d)).toBe(true);
    expect(playableByKeeper({ x: -90 * d, y: 12 }, d)).toBe(false);
    expect(playableByKeeper({ x: 1 * d, y: 0 }, d)).toBe(false);
  }
});
