import { Vector3 } from "three";
import type { Player } from "@blipit/league";
import type { BodyPose, Vec3 } from "@blipit/sports-core/stage";

// Standing for the editor. Match strides, releases and puck contacts are independent.
export function portraitGrip(hand: Player["hand"], body: BodyPose) {
  const side = hand === "L" ? 1 : -1;
  const crown: Vec3 = [-side * 0.43, 1.28, 0.52];
  const toe: Vec3 = [side * 0.51, 0.041, 0.74];
  const shaft = new Vector3(...toe).sub(new Vector3(...crown));
  const length = shaft.length();
  shaft.normalize();
  // Roll each glove around the shaft separately. The upper knuckles
  // drape over the butt, and the guide hand reaches under the stick.
  const axis = shaft.clone().multiplyScalar(-side);
  const down = new Vector3(-axis.y, axis.x, 0).normalize();
  function frame(roll: number, upper: boolean) {
    const fingers = down.clone().applyAxisAngle(axis, roll);
    const palm = axis
      .clone()
      .cross(fingers)
      .multiplyScalar(upper ? -1 : 1);
    return { fingers: fingers.toArray(), palm: palm.toArray() };
  }
  const steering = frame((21 * Math.PI) / 180, true);
  const support = frame(Math.PI / 4, false);
  const grip = {
    upper: 0.04 / length,
    lower: 0.32 / length,
    portrait: { upper: steering.fingers, lower: support.fingers },
  };
  const left = side === 1 ? support : steering;
  const right = side === 1 ? steering : support;
  function wrist(station: number, approach: Vector3): Vec3 {
    const palm = new Vector3(...crown).addScaledVector(shaft, station * length);
    return palm.addScaledVector(approach.projectOnPlane(shaft).normalize(), -0.086).toArray();
  }
  // The steering wrist sits behind the grip, with the elbow up and
  // in front of the chest. Turn the shoulders to let the guide arm reach.
  const top = wrist(grip.upper, down.clone().applyAxisAngle(axis, (65 * Math.PI) / 180));
  const guide = wrist(grip.lower, new Vector3(...support.fingers));
  const elbow: Vec3 = [side * 0.87, 0.5, 0.3];
  return {
    crown,
    toe,
    grip,
    body: {
      ...body,
      chestRot: [-side * 0.49, 0.19, -side * 0.2] as Vec3,
      headRot: [side * 0.49, body.headRot[1], side * 0.2] as Vec3,
      handDirL: left.fingers,
      handDirR: right.fingers,
      palmL: left.palm,
      palmR: right.palm,
      handL: side === 1 ? guide : top,
      handR: side === 1 ? top : guide,
      elbowL: side === 1 ? body.elbowL : elbow,
      elbowR: side === 1 ? elbow : body.elbowR,
    },
  };
}
