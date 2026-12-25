import { describe, expect, it } from "vitest";
import { officialsFor, sightOf } from "./spots";

describe("sightOf", () => {
  it("keeps both goalies in their creases", () => {
    const sight = sightOf({ x: 40, y: 10 });
    expect(sight.home[5]).toEqual({ x: -83, y: 0 });
    expect(sight.away[5]).toEqual({ x: 83, y: 0 });
    expect(sight.puck).toEqual({ x: 40, y: 10 });
  });

  it("puts the lead referee in the zone with the puck and the linesmen on the blue lines", () => {
    const spots = officialsFor({ x: 60, y: 10 });
    expect(spots[0]!.x).toBeGreaterThan(25);
    expect(Math.abs(spots[2]!.x)).toBeLessThan(30);
    expect(Math.abs(spots[3]!.x)).toBeLessThan(30);
    for (const spot of spots) {
      expect(Math.abs(spot.x)).toBeLessThan(100);
      expect(Math.abs(spot.y)).toBeLessThan(42);
    }
  });

  it("defends the net the puck is attacking and holds the other defense back", () => {
    const sight = sightOf({ x: 70, y: 4 });
    const nearNet = (spot: { x: number }) => Math.abs(83 - spot.x);
    for (const defender of [sight.away[3]!, sight.away[4]!]) {
      for (const forward of sight.home.slice(0, 3)) {
        expect(nearNet(defender)).toBeLessThan(nearNet(forward));
      }
    }
    for (const defender of [sight.home[3]!, sight.home[4]!]) {
      expect(Math.abs(defender.x)).toBeLessThan(Math.abs(sight.puck.x));
    }
  });
});
