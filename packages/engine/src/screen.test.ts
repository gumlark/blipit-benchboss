import { expect, it } from "vitest";
import { isScreen } from "./brains";
it("requires traffic in front of the goalie between the release and the crease", () => {
  const net = { x: 86, y: 0 },
    release = { x: 58, y: 10 };
  expect(isScreen(net, release, { x: 72, y: 5 })).toBe(true);
  for (const p of [
    { x: 57, y: 10 },
    { x: 87, y: 0 },
    { x: 72, y: 8 },
    { x: 58, y: 10 },
  ])
    expect(isScreen(net, release, p)).toBe(false);
});
