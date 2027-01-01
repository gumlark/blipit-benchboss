import type { Player } from "@blipit/league";
import type { BodyPose, Vec3 } from "@blipit/sports-core/stage";
import { stickArms } from "./stickArms";

// A quiet ready stance. Lower the knob towards the hip to let the elbow
// hang beside the ribs. The shaft has the same two grips as a moving carry.
export function portraitGrip(hand: Player["hand"], body: BodyPose) {
  const side = hand === "L" ? 1 : -1;
  const crown: Vec3 = [-side * 0.288, 1.17, 0.369];
  const toe: Vec3 = [side * 0.695, 0.041, 0.586];
  const length = Math.hypot(toe[0] - crown[0], toe[1] - crown[1], toe[2] - crown[2]);
  const grip = { upper: 0.04 / length, lower: 0.417 / length };
  return {
    crown,
    toe,
    grip,
    body: {
      ...body,
      chestRot: [-side * 0.19, 0.359, -side * 0.13] as Vec3,
      headRot: [side * 0.19, -0.32, side * 0.13] as Vec3,
      ...stickArms(side, crown, toe, grip),
    },
  };
}
