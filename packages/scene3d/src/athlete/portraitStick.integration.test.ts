import { it, expect } from "vitest";
import { Vector3 } from "three";
import { jointsOf } from "@blipit/sports-core/stage";
import { skating } from "../skate";
import { portraitGrip } from "./portraitGrip";
import { makePlayer } from "@blipit/league";
import { shaft } from "./stick";

for (const hand of ["L", "R"] as const) {
  const rest = (goalie: boolean) =>
    skating({
      t: 0,
      pace: 0,
      yaw: 0,
      edge: 0,
      aim: 0,
      swing: 0,
      goalie,
      hand,
      pose: true,
      official: false,
      butterfly: 0,
      check: 0,
    });
  it("keeps the " + hand + " shot steering hand in line with the forearm", () => {
    const { body, crown, toe, grip } = portraitGrip(hand, rest(false).body);
    const joints = jointsOf(body);
    const axis = new Vector3(...toe).sub(new Vector3(...crown)).normalize();
    for (const side of ["l", "r"] as const) {
      const upper = (hand === "L") === (side === "r");
      const wrist = new Vector3(...joints[side === "l" ? "hand_l" : "hand_r"]);
      const elbow = new Vector3(...joints[side === "l" ? "lowerarm_l" : "lowerarm_r"]);
      const palm = new Vector3(...crown).lerp(new Vector3(...toe), upper ? grip.upper : grip.lower);
      const through = palm.sub(wrist);
      expect(through.length()).toBeCloseTo(0.086, 3);
      expect(Math.abs(through.dot(axis))).toBeLessThan(0.001);
      if (upper) {
        expect((through.angleTo(wrist.sub(elbow)) * 180) / Math.PI).toBeLessThan(30);
        expect(through.z).toBeGreaterThan(0.075);
      }
    }
  });
  for (const goalie of [false, true])
    it(
      "plants the " + hand + (goalie ? " goalie" : " skater") + " stick with a continuous heel",
      () => {
        const player = makePlayer("portrait", goalie ? 18 : 0);
        const stick = shaft({ ...player, hand }, goalie, true);
        const { toe, crown } = goalie ? rest(true) : portraitGrip(hand, rest(false).body);
        const heel = new Vector3(...toe);
        heel.y = stick.restHeight;
        const direction = heel
          .clone()
          .sub(new Vector3(...crown))
          .normalize();
        stick.poseGrip?.(direction);
        const blade = stick.blade.geometry;
        const a = blade.attributes.position;
        const yaw = stick.portraitYaw;
        const up = new Vector3(0, 1, 0);
        const center = new Vector3();
        for (let i = 0; i < 16; i++) center.add(new Vector3().fromBufferAttribute(a, i));
        center.divideScalar(16).applyAxisAngle(up, yaw);
        expect(center.y).toBeGreaterThan(0.06);
        expect(center.clone().cross(direction).length()).toBeLessThan(0.012);
        blade.computeBoundingBox();
        const gap = heel.y + blade.boundingBox!.min.y;
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(0.002);
      },
    );
}
