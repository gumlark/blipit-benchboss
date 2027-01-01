import { Vector3 } from "three";
import type { Player } from "@blipit/league";
import type { BodyPose, Vec3 } from "@blipit/sports-core/stage";

// Standing for the editor. Match strides, releases and puck contacts are independent.
export function portraitGrip(hand: Player["hand"], body: BodyPose) {
  const side = hand === "L" ? 1 : -1;
  const crown: Vec3 = [-side * 0.253, 1.266, 0.347];
  const toe: Vec3 = [side * 0.455, 0.041, 0.718];
  const shaft = new Vector3(...toe).sub(new Vector3(...crown));
  const length = shaft.length();
  shaft.normalize();
  // The knob rests against the little finger. Fingers wrap over the top
  // and under the lower grip, with both wrists behind their palms.
  const grip = { upper: 0.04 / length, lower: 0.322 / length, portrait: true };
  function wrist(station: number, approach: Vector3): Vec3 {
    const palm = new Vector3(...crown).addScaledVector(shaft, station * length);
    return palm.addScaledVector(approach.projectOnPlane(shaft).normalize(), -0.086).toArray();
  }
  const top = wrist(grip.upper, new Vector3(-side * 0.22, 0, 1));
  const guide = wrist(grip.lower, new Vector3(-side * 0.78, -0.38, 0.77));
  const elbow: Vec3 = [-side * 0.21, -1, -0.7];
  return {
    crown,
    toe,
    grip,
    body: {
      ...body,
      handL: side === 1 ? guide : top,
      handR: side === 1 ? top : guide,
      elbowL: side === 1 ? body.elbowL : elbow,
      elbowR: side === 1 ? elbow : body.elbowR,
    },
  };
}
