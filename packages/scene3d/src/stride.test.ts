import { expect, it } from "vitest";
import { Line3, Vector3 } from "three";
import { jointsOf } from "@blipit/sports-core/stage";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "@blipit/engine";
import { orient, strideState } from "./motion";
import { skating, type Stride } from "./skate";

const sprint: Stride = {
  t: 0,
  pace: 1,
  drive: 1,
  edge: 0,
  aim: 0,
  yaw: 0,
  swing: 0,
  official: false,
  goalie: false,
  hand: "L",
  check: 0,
  butterfly: 0,
};

it("loads the opposite hip during the push, recovers inside and keeps a runner on the ice", () => {
  const push = jointsOf(skating(sprint).body);
  const recovery = jointsOf(skating({ ...sprint, t: Math.PI / 2 }).body);
  const plant = jointsOf(skating({ ...sprint, t: Math.PI }).body);
  expect(Math.abs(push.pelvis[0] - push.foot_r[0])).toBeLessThan(0.05);
  expect(push.foot_l[0] - push.pelvis[0]).toBeGreaterThan(0.5);
  expect(push.foot_l[2]).toBeLessThan(-0.26);
  expect(recovery.foot_l[0]).toBeLessThan(0.17);
  expect(recovery.foot_l[1]).toBeGreaterThan(0.24);
  expect(Math.abs(plant.pelvis[0] - plant.foot_l[0])).toBeLessThan(0.05);
  expect(plant.head[2] - plant.pelvis[2]).toBeGreaterThan(0.34);
  for (const edge of [-1, 0, 1])
    for (const backward of [0, 1])
      for (let n = 0; n < 32; n++) {
        const body = skating({ ...sprint, t: (n * Math.PI) / 16, edge, backward }).body;
        const { foot_l, foot_r } = jointsOf(body);
        expect(Math.min(foot_l[1], foot_r[1])).toBeCloseTo(0.16, 5);
        if (backward) expect(Math.max(foot_l[1], foot_r[1])).toBeLessThan(0.18);
      }
});

it("carries both hands through a fixed-length release arc without changing a puck target", () => {
  for (const hand of ["L", "R"] as const) {
    for (const swing of [0, 0.25, 0.56, 0.8, 1]) {
      const { crown, toe } = skating({ ...sprint, hand, swing });
      expect(new Vector3(...crown).distanceTo(new Vector3(...toe))).toBeCloseTo(1.39, 5);
      if (swing === 1) expect(toe[2]).toBeGreaterThan(1.4);
    }
    for (const x of [-0.62, 0.09, 0.64]) {
      const blade = [x, 0.039, 0.88] as const;
      const { toe, body } = skating({ ...sprint, hand, blade });
      expect(toe).toEqual(blade);
      const joints = jointsOf(body);
      for (const [goal, actual] of [
        [body.handL, joints.hand_l],
        [body.handR, joints.hand_r],
      ])
        expect(new Vector3(...actual).distanceTo(new Vector3(...goal))).toBeLessThan(0.05);
    }
  }
});

it("sets just two blades beside the landing spot, then puts the winner’s blade on the puck", () => {
  const [away, home] = makeLeague();
  const g = start(away, home, "winter0");
  while (g.wait > 1) step(g);
  const f = frame(g);
  const centres = f.players.filter((a) => {
    const m = strideState(a.i);
    orient(m, a, f, 0, true);
    return m.draw === 1;
  });
  expect(centres).toHaveLength(2);
  step(g);
  expect(centres.some((c) => c.i === g.puck.owner)).toBe(true);
  for (const c of centres) {
    const height = g.teams[c.side].players[c.slot].height / 72;
    const depth = (Math.hypot(f.puck.x - c.x, f.puck.y - c.y) * 0.3048) / height;
    const faceoff = { weight: 1, depth };
    for (const hand of ["L", "R"] as const) {
      const side = hand === "L" ? 1 : -1;
      const contact = (won: boolean) => {
        const { body, toe } = skating({
          ...sprint,
          hand,
          pace: 0,
          faceoff,
          blade: won ? [side * 0.13, 0.039, depth - 0.071] : undefined,
        });
        expect(body.pelvis[1]).toBeLessThan(0.8);
        const heel = new Vector3(...toe);
        const tip = new Vector3(0, 0, 0.3)
          .applyAxisAngle(new Vector3(0, 1, 0), -side * 1.025)
          .add(heel);
        const blade = new Line3(heel, tip);
        const puck = new Vector3(0, 0.039, depth);
        return height * puck.distanceTo(blade.closestPointToPoint(puck, true, new Vector3()));
      };
      expect(contact(false)).toBeGreaterThan(0.05);
      expect(contact(false)).toBeLessThan(0.105);
      expect(contact(true)).toBeLessThan(0.012);
    }
  }
});
