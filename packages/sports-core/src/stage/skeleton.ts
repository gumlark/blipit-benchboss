import type { Vec3 } from "./coordinates";
import restData from "./skeletonRest.json";
import type { BoneName, SkeletonRest } from "./types";
import { length, sub } from "./vec";

export type Side = "l" | "r";
export const SIDES: readonly Side[] = ["l", "r"];

export const REST_SKELETON = restData as unknown as SkeletonRest;

/** Bind-pose hand frames: wrist-to-knuckle direction and the normal pointing out of the palm. */
export const REST_HANDS: Record<Side, { direction: Vec3; palm: Vec3 }> = {
  l: {
    direction: restData.hands.hand_l.direction as unknown as Vec3,
    palm: restData.hands.hand_l.palm as unknown as Vec3,
  },
  r: {
    direction: restData.hands.hand_r.direction as unknown as Vec3,
    palm: restData.hands.hand_r.palm as unknown as Vec3,
  },
};

export const boneOffset = (rest: SkeletonRest, bone: BoneName): Vec3 => {
  const { parent, position } = rest.bones[bone];
  return parent ? sub(position, rest.bones[parent].position) : position;
};
export const boneLength = (rest: SkeletonRest, from: BoneName, to: BoneName): number =>
  length(sub(rest.bones[to].position, rest.bones[from].position));

/** Heights of the ankle and ball joint above the ground with the foot flat. */
export const ANKLE_HEIGHT = REST_SKELETON.bones.foot_l.position[1];
export const BALL_HEIGHT = REST_SKELETON.bones.ball_l.position[1];
/** Ankle to ball joint along the foot. */
export const FOOT_LENGTH =
  REST_SKELETON.bones.ball_l.position[2] - REST_SKELETON.bones.foot_l.position[2];

export const ARM_REACH =
  boneLength(REST_SKELETON, "upperarm_l", "lowerarm_l") +
  boneLength(REST_SKELETON, "lowerarm_l", "hand_l");
export const LEG_REACH =
  boneLength(REST_SKELETON, "thigh_l", "calf_l") + boneLength(REST_SKELETON, "calf_l", "foot_l");
