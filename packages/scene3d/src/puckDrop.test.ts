import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "@blipit/engine";
import { jointsOf } from "@blipit/sports-core/stage";
import { sample } from "./director";
import { skating } from "./skate";
import { official, officialPerson } from "./crew";
import { puckDrop, type PuckDrop } from "./puckDrop";

const [a, b] = makeLeague();
function drawRig(drop: PuckDrop) {
  const { body } = skating({
    t: 0,
    pace: 0,
    edge: 0,
    aim: 0,
    yaw: 0,
    swing: 0,
    check: 0,
    goalie: false,
    official: true,
    butterfly: 0,
    hand: "L",
    signal: "Covered by Xu",
    drop,
  });
  return { body, joints: jointsOf(body) };
}
it("positions the puck between the official's fingers until release at each end", () => {
  const opening = frame(start(a, b, "scope-7"));
  for (const [x, y, id] of [
    [0, 0, 40],
    [69, -22, 42],
    [-69, 22, 43],
  ]) {
    for (const remaining of [1.85, 0.77, 0.54, 0.41, 0.338]) {
      const f = { ...opening, wait: 1, tick: 10 - remaining * 5, puck: { ...opening.puck, x, y } };
      const draw = puckDrop(f, 10)!;
      expect(draw.official).toBe(id);
      const ref = official(f, id);
      const { joints, body } = drawRig(draw);
      const scale = officialPerson(id, a.players[0]).height / 72 / 0.3048;
      const [u, v, w] = joints.fingers_r;
      expect(
        Math.hypot(u * scale + ref.x - draw.x, v * scale - draw.height, w * scale + ref.y - draw.z),
      ).toBeLessThan(0.125);
      expect(body.gripR).toBeGreaterThan(0.6);
      expect(joints.hand_r[2]).toBeCloseTo(draw.wrist[2], 4);
      expect(joints.hand_r[1]).toBeCloseTo(draw.wrist[1], 4);
    }
  }
});
it("follows gravity and lands at the draw spot when the simulator awards possession", () => {
  const game = start(a, b, "scope-7");
  for (let i = 0; i < 7; i++) step(game);
  let previous = frame(game);
  const heights: number[] = [];
  for (let i = 0; i < 2; i++) {
    step(game);
    const current = frame(game);
    for (let j = 0; j < 20; j++) {
      const view = sample(previous, current, j / 20);
      const p = puckDrop(view, current.tick)!;
      if (p.fall > 0) {
        expect(p.x).toBe(0);
        expect(p.z).toBe(0);
        heights.push(p.height);
      }
    }
    previous = current;
  }
  expect(heights.length).toBeGreaterThan(30);
  for (let j = 2; j < heights.length; j++) {
    const acceleration = (heights[j] - 2 * heights[j - 1] + heights[j - 2]) / 0.0001;
    expect(acceleration).toBeCloseTo(-9.80665 / 0.3048, 4);
  }
  const final = puckDrop(previous, previous.tick)!;
  expect(final.height).toBeCloseTo(0.049, 5);
  expect(drawRig(final).body.gripR).toBe(0);
  step(game);
  expect(game.puck.owner).toBeGreaterThanOrEqual(0);
  expect(puckDrop(frame(game), game.tick)).toBeUndefined();
});
it("respects a save freeze, starts only with the new lineup, and never moves the recorded puck", () => {
  const game = start(a, b, "scope-7");
  let frozen = false;
  for (let i = 0; i < 4000; i++) {
    step(game);
    const f = frame(game);
    if (f.saveContact?.response === "freeze") frozen = true;
    if (!frozen) continue;
    const before = structuredClone(f);
    const drop = puckDrop(f, f.tick);
    expect(f).toEqual(before);
    if (f.saveContact) expect(drop).toBeUndefined();
    if (drop) {
      expect(f.phase).toBe("faceoff");
      expect(f.players.some((p) => p.action === "faceoff")).toBe(true);
      expect(drop.height).toBeGreaterThan(2.5);
      return;
    }
  }
  throw Error("No freeze and subsequent draw found");
});
