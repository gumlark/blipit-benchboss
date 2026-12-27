import { expect, it } from "vitest";
import { HOUSE_SHAPE, SPONSORS } from "@gumlark/blipit-components/boards";
import { panelPlan } from "./boards";

it("fits the studio signs and sponsor rotation between kickplate and rail without stretching the artwork", () => {
  const circumference = 346 + 56 * Math.PI,
    h = 2.9;
  const layout = panelPlan(circumference, h);
  expect(layout.flatMap((panel) => (panel.sponsor ? [panel.sponsor.name] : []))).toEqual(
    SPONSORS.map((s) => s.name),
  );
  expect(layout.map((p) => p.house)).toEqual(
    expect.arrayContaining(["gumlark", "verticopolis", "yourAd"]),
  );
  let last = 0;
  for (const {
    house,
    rect: [x, y, width, height],
  } of layout) {
    expect(x).toBeGreaterThan(last);
    expect(y).toBeGreaterThan(0);
    expect(y + height).toBeLessThan(h);
    if (house) expect(width / height).toBeCloseTo(HOUSE_SHAPE[house]);
    last = x + width;
  }
  expect(last).toBeLessThan(circumference / 2);
});
