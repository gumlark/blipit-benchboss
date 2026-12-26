import type { Vec3 } from "./coordinates";

/**
 * Motion contract shared by the play-script builder, the pose solver and the renderer.
 *
 * Everything is in the actor's own frame, for a reference athlete 1.83 m tall: origin on the
 * ground between the feet, facing +z, the actor's LEFT is +x, +y up. Angles are radians.
 */
export type Quat = readonly [x: number, y: number, z: number, w: number];

/** Goal-space pose. The solver turns it into bone rotations with two-bone IK. */
export interface BodyPose {
  pelvis: Vec3;
  /** yaw (about y), pitch (about x, positive leans forward), roll (about z). */
  pelvisRot: Vec3;
  /** Relative to the pelvis, spread over the spine. Same component order. */
  chestRot: Vec3;
  /** Relative to the chest. */
  headRot: Vec3;
  /** Wrist goals. */
  handL: Vec3;
  handR: Vec3;
  /** Direction from wrist to knuckles, and the palm normal. */
  handDirL: Vec3;
  handDirR: Vec3;
  palmL: Vec3;
  palmR: Vec3;
  /** Directions the elbows and knees point toward. */
  elbowL: Vec3;
  elbowR: Vec3;
  kneeL: Vec3;
  kneeR: Vec3;
  /** Ankle goals, then foot yaw and pitch (positive = toe down). */
  footL: Vec3;
  footR: Vec3;
  footRotL: readonly [yaw: number, pitch: number];
  footRotR: readonly [yaw: number, pitch: number];
  /** How far each foot hangs from its shin, toes pointed, instead: 0 planted … 1 loose. */
  footLoose?: readonly [left: number, right: number];
  /** 0 open hand … 1 fist. */
  gripL: number;
  gripR: number;
}
export const BONES = [
  "pelvis",
  "spine_01",
  "spine_02",
  "spine_03",
  "neck_01",
  "head",
  "clavicle_l",
  "upperarm_l",
  "lowerarm_l",
  "hand_l",
  "clavicle_r",
  "upperarm_r",
  "lowerarm_r",
  "hand_r",
  "thigh_l",
  "calf_l",
  "foot_l",
  "ball_l",
  "thigh_r",
  "calf_r",
  "foot_r",
  "ball_r",
  "fingers_l",
  "fingers_r",
  "thumb_l",
  "thumb_r",
] as const;
export type BoneName = (typeof BONES)[number];

/**
 * Bind-pose skeleton. Every bone is bound with an identity orientation, so a bone's local
 * rotation is simply its world rotation relative to its parent's.
 */
export interface SkeletonRest {
  bones: Record<BoneName, { parent: BoneName | null; position: Vec3 }>;
}

export interface SolvedPose {
  pelvisPosition: Vec3;
  rotations: Record<BoneName, Quat>;
}

export type SolvePose = (pose: BodyPose, rest: SkeletonRest) => SolvedPose;
