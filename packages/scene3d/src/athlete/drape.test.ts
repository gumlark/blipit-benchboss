import { expect, it } from "vitest";
import { drape } from "./drape";

it("keeps the hem outside the hip pads, with a longer tail and level front lettering", () => {
  for (const build of [-0.84, 0.84])
    for (const goalie of [false, true]) {
      const at = (height: number, angle: number) => drape(height, angle, build, 0.3, goalie);
      const front = at(0.92, 0),
        side = at(0.92, Math.PI / 2),
        tail = at(0.92, Math.PI);
      expect(side.x).toBeGreaterThan(0.25);
      expect(front.z).toBeGreaterThan(0.205);
      expect(tail.z).toBeLessThan(-0.15);
      expect(tail.y).toBeLessThan(front.y - 0.015);
      expect(front.y).toBeLessThan(side.y);
      for (let i = 0; i < 32; i++) {
        const p = at(0.92, (i * Math.PI) / 16);
        expect(Math.hypot(p.x / 0.242, (p.z - 0.02) / 0.18)).toBeGreaterThan(1);
        expect(at(1.34, (i * Math.PI) / 16).y).toBeCloseTo(1.34);
      }
    }
});
it("allows room for goalie pads without widening the neck", () => {
  const sample = (goalie: boolean, h: number) => drape(h, Math.PI / 2, 0, 0, goalie);
  expect(sample(true, 1.38).x).toBeGreaterThan(sample(false, 1.38).x + 0.012);
  expect(sample(true, 1.54).x).toBeCloseTo(sample(false, 1.54).x, 4);
  expect(drape(1.54, 0, 0, 0, false).y).toBeLessThan(1.5);
});

it("carries the yoke out to the shoulder joint without a trough beside the collar", () => {
  for (const build of [-0.84, 0.84])
    for (const side of [-1, 1]) {
      const yoke = drape(1.52, (side * Math.PI) / 2, build, 0, false);
      const collar = drape(1.54, (side * Math.PI) / 2, build, 0, false);
      expect(Math.abs(yoke.x)).toBeGreaterThan(0.213);
      expect(collar.y - yoke.y).toBeGreaterThan(0);
      expect(collar.y - yoke.y).toBeLessThan(0.01);
    }
});
