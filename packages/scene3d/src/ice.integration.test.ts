import { expect, it } from "vitest";
import { netPoint } from "./cage";

it("leaves the six foot mouth clear with a curved, shallower roof on either end", () => {
  for (const h of [0, 0.25, 0.5, 0.75, 1]) {
    expect(netPoint(0, h).z).toBeCloseTo(-3);
    expect(netPoint(1, h).z).toBeCloseTo(3);
    for (let j = 0; j <= 44; j++) {
      const p = netPoint(j / 44, h),
        q = netPoint(1 - j / 44, h);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(4);
      expect(p.z).toBeCloseTo(-q.z);
      expect(p.x).toBeCloseTo(q.x);
    }
  }
  expect(netPoint(0.5, 1).x).toBeLessThan(netPoint(0.5, 0).x);
  expect(netPoint(0.5, 1).y).toBe(4);
});
