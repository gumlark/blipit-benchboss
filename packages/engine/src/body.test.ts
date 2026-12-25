import { describe, expect, it } from "vitest";
import { leanOf, ratesWithBodies } from "./body";
import type { Rates } from "./types";

const rates = { gf: 3, ga: 3, sf: 28, sa: 28, miss: 14, blocked: 15, hits: 20, pen: 3, pim: 8, fo: 50, ppg: 0.5, shg: 0.05 } satisfies Rates;

describe("leanOf", () => {
  it("gives a heavier club more hits than a lighter one", () => {
    const heavy = leanOf([{ heightCm: 188, weightKg: 104 }]);
    const light = leanOf([{ heightCm: 178, weightKg: 80 }]);
    expect(heavy.hits).toBeGreaterThan(light.hits);
    expect(heavy.pen).toBeGreaterThan(light.pen);
    expect(ratesWithBodies(rates, [{ heightCm: 190, weightKg: 100 }]).sf).toBeGreaterThan(rates.sf);
  });
});
