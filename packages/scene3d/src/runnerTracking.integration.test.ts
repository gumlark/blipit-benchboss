import { expect, it } from "vitest";
import { Object3D, Vector3 } from "three";
import { runnerTracking } from "./runnerTracking";
import { skating } from "./skate";

function stance(t: number, backward = 0) {
  return skating({
    t,
    backward,
    pace: 1,
    drive: 0.8,
    edge: 0,
    aim: 0,
    yaw: 0,
    swing: 0,
    official: false,
    goalie: false,
    hand: "L",
    check: 0,
    butterfly: 0,
  }).body;
}

it.each([15, 60])(
  "reduces lateral slip through moving forward and reverse strides at %i Hz",
  (hz) => {
    for (const reverse of [0, 1]) {
      const run = runnerTracking();
      const root = new Object3D();
      root.scale.setScalar((reverse ? 0.93 : 1.08) / 0.3048);
      const previous = [new Vector3(), new Vector3()];
      const oldYaw = [0, 0],
        oldCorrected = [0, 0];
      let plain = 0,
        tracked = 0,
        planted = 0;
      for (let n = 0; n <= hz * 3; n++) {
        const t = n / hz;
        root.position.set(5 * t, 0, (reverse ? -20 : 20) * t);
        root.rotation.y = 0.15 * Math.sin(t * 2);
        const pose = stance(9 * t, reverse);
        const before = [pose.footRotL, pose.footRotR];
        const height = [pose.footL[1], pose.footR[1]];
        run(pose, root, 1 / hz, n === 0);
        const ankle = [pose.footL, pose.footR];
        const after = [pose.footRotL, pose.footRotR];
        for (const i of [0, 1]) {
          expect(ankle[i][1]).toBe(height[i]);
          expect(after[i][1]).toBe(before[i][1]);
          expect(Math.abs(after[i][0] - before[i][0])).toBeLessThan(0.55);
          const now = root.localToWorld(new Vector3(...ankle[i]));
          const prior = previous[i];
          const base = root.rotation.y + before[i][0],
            corrected = root.rotation.y + after[i][0];
          // Compare both orientations on exactly the same ice-contact intervals.
          if (n && now.y <= 0.16001 * root.scale.y && prior.y <= 0.16001 * root.scale.y) {
            const lateral = (yaw: number) =>
              Math.abs((now.x - prior.x) * Math.cos(yaw) - (now.z - prior.z) * Math.sin(yaw));
            plain += lateral((base + oldYaw[i]) / 2);
            tracked += lateral((corrected + oldCorrected[i]) / 2);
            planted++;
          }
          prior.copy(now);
          oldYaw[i] = base;
          oldCorrected[i] = corrected;
        }
      }
      expect(planted).toBeGreaterThan(hz);
      expect(tracked).toBeLessThan(plain * 0.6);
    }
  },
);

it("holds the correction at pause, reseeds both skates on a seek and never flips on reversal", () => {
  const root = new Object3D(),
    run = runnerTracking();
  const pose = stance(0);
  const yaw = () => [pose.footRotL[0], pose.footRotR[0]];
  const original = yaw();
  run(pose, root, 0, true);
  root.position.x = 1;
  run(pose, root, 0.1, false);
  const moving = yaw();
  for (const i of [0, 1]) expect(Math.abs(moving[i] - original[i])).toBeGreaterThan(0.1);
  run(pose, root, 0, false);
  expect(yaw()).toEqual(moving);
  const fresh = stance(0);
  run(fresh, root, 0, false);
  expect([fresh.footRotL[0], fresh.footRotR[0]]).toEqual(moving);
  root.position.x = -77;
  run(pose, root, 0, true);
  expect(yaw()).toEqual(original);
  root.position.z = -2;
  run(pose, root, 0.1, false);
  root.position.z = -4;
  run(pose, root, 0.1, false);
  const backward = yaw();
  root.position.z = -2;
  run(pose, root, 0.1, false);
  for (const i of [0, 1]) expect(Math.abs(backward[i] - yaw()[i])).toBeLessThan(0.02);
});

it("ignores idle drift and leaves the airborne runner free to recover", () => {
  const root = new Object3D(),
    run = runnerTracking();
  const pose = stance(Math.PI / 2);
  const { footRotL, footRotR } = pose;
  expect(pose.footL[1]).toBeGreaterThan(0.19);
  expect(pose.footR[1]).toBeCloseTo(0.16);
  run(pose, root, 0, true);
  root.position.x = 0.01;
  run(pose, root, 0.1, false);
  expect(pose.footRotR).toEqual(footRotR);
  root.position.x = 1;
  run(pose, root, 0.1, false);
  expect(pose.footRotL).toEqual(footRotL);
  expect(pose.footRotR[0]).not.toBe(footRotR[0]);
});
