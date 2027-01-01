import { it, expect } from "vitest";
import { portraitCage } from "./portraitCage";

it("joins the cheek rails to every crossbar and leaves the central eye opening clear", () => {
  const wires = portraitCage();
  const [chin, , , nose, brow] = wires;
  expect(chin[16][1]).toBeLessThan(-100);
  expect(nose[16][2]).toBeGreaterThan(brow[16][2]);
  for (const [index, end] of [
    [5, 0],
    [7, 32],
  ]) {
    expect(wires[index]).toEqual(wires.slice(0, 5).map((bar) => bar[end]));
  }
  for (const wire of wires)
    for (const [x, y] of wire) {
      if (y >= 0 && y <= 35) expect(Math.abs(x)).toBeGreaterThan(45);
    }
});
