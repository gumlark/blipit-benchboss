import { expect, it } from "vitest";
import { start, frame, step } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { goalPuck, heldByGoalie } from "./goalPuck";

it("settles a real goal in the mesh on both ends without changing the score sample", () => {
  const [a, b] = makeLeague(),
    g = start(a, b, "scope-81");
  while (g.tick < 36) step(g);
  const crossing = frame(g);
  expect(crossing.wait).toBe(20);
  expect(goalPuck(crossing, 36)?.x).toBeCloseTo(crossing.puck.x);
  expect(goalPuck({ ...crossing, tick: 35.9 }, 36)).toBeUndefined();
  const puck = { ...crossing.puck };
  for (const side of [-1, 1]) {
    const stopped = {
      ...crossing,
      tick: 42,
      wait: 14,
      puck: { ...puck, x: puck.x * side, vx: puck.vx * side },
    };
    const settled = goalPuck(stopped, 42)!;
    expect(settled.y).toBeCloseTo(0.049);
    expect(settled.x * side).toBeGreaterThan(89.125);
    expect(settled.x * side).toBeLessThan(92.3);
    expect(goalPuck({ ...stopped, wait: 4 }, 52)).toBeUndefined();
  }
  expect(frame(g)).toEqual(crossing);
});

it("leaves the puck visible through contact and covers it only on a freeze", () => {
  const [a, b] = makeLeague(),
    g = start(a, b, "scope-7");
  while (g.tick < 29) step(g);
  const f = frame(g);
  expect(f.saveContact?.response).toBe("freeze");
  expect(heldByGoalie(f)).toBe(false);
  expect(heldByGoalie({ ...f, tick: f.tick + 0.55 })).toBe(true);
  expect(
    heldByGoalie({
      ...f,
      tick: f.tick + 1,
      saveContact: { ...f.saveContact!, response: "outlet" },
    }),
  ).toBe(false);
});
