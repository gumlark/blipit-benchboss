import { approachResultTick, type Actor, type Frame } from "@blipit/engine";
import { jointsOf, type BodyPose, type Vec3 } from "@blipit/sports-core/stage";
import { Matrix4, Quaternion, Vector3 } from "three";
import { smooth, vec } from "./shape";

const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const blend = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  blend(a[0], b[0], t),
  blend(a[1], b[1], t),
  blend(a[2], b[2], t),
];

export type Read = {
  piece: "stick" | "pad" | "glove" | "blocker" | "chest";
  x: number;
  y: number;
  front: number;
  drive: number;
  drop: number;
  contact: number;
  cover: number;
  /** Finger closure after a secured catch. A projected shot never closes the web. */
  close?: number;
};

// Each pad runs back from the knees to the toe of the skate. Both the
// visible pad and the point of impact use this plane in a full butterfly.
export const butterflyPad = { toe: 0.64, depth: 0.055, slope: 0.4 };

function padContact(x: number, h: number, lean: number): Vec3 {
  const { toe, depth, slope } = butterflyPad;
  const side = clamp(x - lean, -toe, toe);
  // Allow for the front roll and puck radius, including the kick at the toe.
  const front = 0.119 + 0.046 * smooth((Math.abs(side) - 0.53) / 0.11);
  return [lean + side, clamp(h, 0.045, 0.263), depth + slope * (toe - Math.abs(side)) + front];
}

/** Match the plane of a real save to a pose. Loose shots are projected only
 * from current velocity. The attempted save never decides the result. */
export function keeperRead(f: Frame, a: Actor, hand: "L" | "R", height: number): Read | undefined {
  if (a.action === "bench" || a.action === "faceoff") return;
  const d = (a.side + (f.approach?.kind === "shootout" ? 1 : f.period)) % 2 ? 1 : -1;
  const p = f.puck;
  const record = f.saveContact?.goalie === a.i ? f.saveContact : undefined;
  const approach = f.approach?.goalie === a.i ? f.approach : undefined;
  const result = approach && (approach.stage === "save" || approach.stage === "goal");
  const dt = record
    ? (f.tick - record.tick) / 5
    : result
      ? (f.tick - approachResultTick(approach)) / 5
      : 0;
  const front = (d * Math.PI) / 2;
  const caught =
    approach?.stage === "save" ||
    record?.response === "freeze" ||
    (!!f.signal?.startsWith("Covered by") && (f.wait ?? 5) > 4);
  const held =
    approach?.stage === "save" || (!approach && a.action === "save" && (caught || p.owner !== a.i));
  const actual = record !== undefined || held;
  const eta = p.vx !== 0 ? (a.x + d - p.x) / p.vx : Infinity;
  const incoming = p.owner < 0 && d * p.vx < -24 && eta > -0.04 && eta < 0.39 && Math.abs(a.x) > 65;
  if (!actual && !incoming && !result) return;
  const time = actual || result ? 0 : Math.max(0, eta);
  const offset = record?.y ?? p.y + p.vy * time;
  const scale = 0.3048 / height;
  const X = (a.y - offset) * scale * d;
  if (!actual && Math.abs(X) > 1.42) return;
  const x = clamp(X, -1.025, 1.025);
  const y = clamp((record?.z ?? p.z + p.vz * time - 16 * time * time) * scale, 0.041, 1.31);
  const catching = hand === "L" ? 1 : -1;
  const side = x * catching;
  const piece =
    y < 0.305
      ? Math.abs(x) < 0.203 && y < 0.136
        ? "stick"
        : "pad"
      : y > 0.51 && Math.abs(x) < 0.142
        ? "chest"
        : side > 0
          ? "glove"
          : "blocker";
  const windup =
    record || result
      ? smooth((dt + 0.37) / 0.34)
      : actual
        ? 1
        : 0.66 * smooth((0.39 - time) / 0.29);
  const stand =
    record?.response === "outlet"
      ? smooth((dt - 0.045) / 0.43)
      : caught
        ? 0
        : smooth((dt - 0.16) / 0.64);
  const drive = windup * (1 - stand);
  const contact = actual
    ? smooth((dt + 0.115) / 0.115) * (caught && !result ? 1 : 1 - smooth(dt / 0.2))
    : 0;
  // Secure a high catch before folding over it. The hips must come down
  // with the hand or the arm reaches its limit above the ice.
  const high = smooth((y - 0.54) / 0.68);
  const fold = smooth((dt - 0.085 * high) / (0.275 + 0.135 * high));
  const cover = caught ? (record || result ? fold : 1) : 0;
  // The hands can still react above the belt with both pads down. Keep the
  // skates loaded for shots high enough to require the extra shoulder reach.
  const drop = drive * blend(1, 0.29, smooth((y - 0.9) / 0.32) * (1 - cover));
  const read: Read = { piece, x, y, front, drive, drop, contact, cover };
  const secured = record ? record.response === "freeze" || record.response === "outlet" : caught;
  if (actual && piece === "glove" && secured)
    return { ...read, close: smooth((dt + 0.025) / 0.12) * (1 - stand) };
  return read;
}

/** The local web is at [0, .18, -.055] relative to the wrist. Match the
 * solver's orthogonal finger and palm axes even as the wrist turns down. */
function catchingWrist(pocket: Vec3, fingers: Vec3, palm: Vec3): Vec3 {
  const axis = vec(fingers).normalize();
  const facing = vec(palm);
  facing.addScaledVector(axis, -axis.dot(facing)).normalize();
  return vec(pocket).addScaledVector(axis, -0.18).addScaledVector(facing, -0.055).toArray();
}

function gloveFrame(fingers: Vec3, palm: Vec3) {
  const axis = vec(fingers).normalize();
  const across = vec(palm).cross(axis).normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(across, axis, across.clone().cross(axis)),
  );
}

// Rotate the entire pocket as one piece. Interpolating fingers and palm
// separately can twist the thumb through a half turn on low shots.
function turnCatcher(open: Vec3, side: number, cover: number): { dir: Vec3; palm: Vec3 } {
  const palm: Vec3 = [0, 0.03, 1];
  if (!cover) return { dir: open, palm };
  const closed = gloveFrame([-side * 0.18, -0.21, 0.96], [0, -0.98, -0.2]);
  const turn = gloveFrame(open, palm).slerp(closed, cover);
  return {
    dir: new Vector3(0, 1, 0).applyQuaternion(turn).toArray(),
    palm: new Vector3(0, 0, -1).applyQuaternion(turn).toArray(),
  };
}

/** The blocker stays on the handle while the paddle guards the ice. */
export function keeperPose(b: BodyPose, s: number, drop: number, read?: Read, blade?: Vec3) {
  const glove = -s,
    x = read?.x ?? 0,
    h = read?.y ?? 0,
    t = read?.drive ?? 0;
  const cover = (read?.cover ?? 0) * t;
  const piece = read?.piece;
  const high = piece === "glove" || piece === "blocker" ? t : 0;
  // Shift the hips on a wide reach, and hinge at the waist to take low
  // catches in front of the knee rolls without lengthening the arms.
  const wide = high * smooth((Math.abs(x) - 0.72) / 0.3) * (1 - cover);
  const scoop = high * smooth((0.57 - h) / 0.26) * (1 - cover);
  const lean = clamp(x * 0.29 * (1 - 0.48 * cover), -0.235, 0.235) * t + Math.sign(x) * 0.15 * wide;
  const stretch = Math.max(0, Math.abs(x) - 0.515) * t;
  b.pelvis = [
    b.pelvis[0] * (1 - drop) + lean,
    b.pelvis[1] - 0.049 * cover,
    b.pelvis[2] + 0.017 * drop,
  ];
  b.chestRot = [
    -lean * 0.4,
    b.chestRot[1] + 0.93 * cover + 0.36 * scoop + 0.11 * t * (1 - high),
    b.chestRot[2] * (1 - t) - lean * 0.97,
  ];
  b.headRot = [
    b.headRot[0] * (1 - t) + x * 0.48 * t,
    b.headRot[1] + (0.47 - 0.34 * h) * t - 0.19 * cover,
    -b.chestRot[2] * 0.5,
  ];
  // Plant on the knees and roll the skates out behind the pads. As the
  // shin turns, the ankle rises slightly over the inside edge of the blade.
  const flare = smooth((drop - 0.19) / 0.78);
  const ankle = 0.16 + 0.085 * flare * (1 - flare) + 0.002 * flare;
  const boot = (foot: Vec3, side: number): Vec3 => [
    lean + blend(foot[0] + (side * x > 0 ? side * stretch * 0.28 : 0), side * 0.49, flare),
    ankle,
    blend(foot[2], -0.06, flare),
  ];
  b.footL = boot(b.footL, 1);
  b.footR = boot(b.footR, -1);
  b.footRotL = [blend(b.footRotL[0], 1.11, flare), 0];
  b.footRotR = [blend(b.footRotR[0], -1.11, flare), 0];
  b.footLoose = [0.46 * flare, 0.46 * flare];
  const knee = 0.03 - 0.83 * drop + 0.22 * cover;
  b.kneeL = [0.14 - 0.735 * drop, knee, 1];
  b.kneeR = [-0.14 + 0.735 * drop, knee, 1];

  const catchReach = piece === "glove" ? t : 0;
  const blockReach = piece === "blocker" ? t : 0;
  const low = piece === "pad" || piece === "stick" ? t : 0;
  const y = b.pelvis[1];
  const closed = clamp(x, -0.08, 0.08) + glove * 0.07;
  const seal: Vec3 = [closed, 0.079, 0.7];
  const pocket = mix(
    mix(
      [glove * 0.49 + lean, y + 0.42 - 0.08 * low, 0.445],
      [x, Math.max(0.32, h), 0.45 + 0.13 * smooth((0.51 - h) / 0.2)],
      catchReach,
    ),
    seal,
    cover,
  );
  // Sweep forward over the thigh rises before laying the pocket flat.
  const gloveCenter: Vec3 = [pocket[0], pocket[1], pocket[2] + 0.5 * cover * (1 - cover)];
  // Sweep the catching hand inward with the elbow outside the wrist.
  // At the ice, point the fingers forward and keep the thumb inboard.
  const catchAngle = blend(0.6, -0.64, smooth((1.12 - h) / 0.78));
  const inside = 1 - smooth((Math.abs(x) - 0.12) / 0.44);
  const { dir, palm } = turnCatcher(
    [
      glove * (0.54 + 0.29 * catchReach),
      blend(0.842, catchAngle, catchReach),
      0.04 + (0.37 + 0.32 * inside) * catchReach,
    ],
    glove,
    cover,
  );
  const wrist = catchingWrist(gloveCenter, dir, palm);
  const block = mix(
    [s * (0.357 - 0.066 * drop) + lean, y + 0.124 - 0.083 * low, 0.469],
    [x, h, 0.42],
    blockReach,
  );
  const stick = piece === "stick" ? t : 0;
  // A secured outlet is lowered to the stick only after the catch. Keep
  // the paddle outside the rising pads during the first recovery step.
  const pickup = blade ? 1 - smooth((t - 0.04) / 0.49) : 0;
  const bladeX = blend(lean * 0.7, x, stick);
  const reach = blend(0.735 + 0.036 * drop, clamp(blade?.[2] ?? 0.735, 0.445, 0.88), pickup);
  const toe: Vec3 = [
    blend(bladeX, blade?.[0] ?? bladeX, pickup) +
      s * 0.17 +
      blockReach * clamp(x * 0.45, -0.4, 0.4),
    // The curved edge extends 38 mm below the blade axis before its
    // 1.36 keeper scale. Leave a fraction of a millimetre at the ice.
    Math.max(0.052, block[1] - 0.89),
    Math.max(reach, 0.445 + drop * 0.22),
  ];
  // A low blocker tilts towards the paddle around the same impact point.
  // Keep the board-facing normal perpendicular to the knuckle line.
  const impact: Vec3 = [block[0], block[1], block[2] + 0.108];
  const pitch = clamp(Math.atan2(toe[2] - impact[2], impact[1] - toe[1]) - 0.27, 0.17, 0.5);
  const board = new Vector3(0, Math.sin(pitch), Math.cos(pitch));
  const down = new Vector3(s * 0.04, -board.z, board.y).normalize();
  const outside = down.clone().cross(board).multiplyScalar(-s);
  const hand: Vec3 = vec(impact)
    .addScaledVector(down, -0.087)
    .addScaledVector(board, -0.167)
    .toArray();
  // The lower edge of the four fingers rests on the paddle flare. Keep
  // the shaft outside the forearm instead of running through the wrist.
  const crown: Vec3 = vec(hand)
    .addScaledVector(down, 0.111)
    .addScaledVector(outside, 0.086 + 0.018 * (1 - smooth(Math.abs(block[0]) / 0.19)))
    .addScaledVector(board, -0.03)
    .toArray();
  const blocker: Vec3 = down.toArray();
  const blockerPalm: Vec3 = board.negate().toArray();
  // The catching elbow trails the pocket. Tuck the stick elbow inside
  // the handle when the blocker comes across the chest.
  const stickElbow: Vec3 = [
    -s * (0.85 + 0.9 * (1 - smooth(Math.abs(block[0]) / 0.28))),
    -0.38,
    -0.36,
  ];
  b.elbowL = glove === 1 ? [0.12, -1, -0.65] : stickElbow;
  b.elbowR = glove === -1 ? [-0.12, -1, -0.65] : stickElbow;
  b.handL = glove === 1 ? wrist : hand;
  b.handR = glove === 1 ? hand : wrist;
  b.handDirL = glove === 1 ? dir : blocker;
  b.handDirR = glove === 1 ? blocker : dir;
  b.palmL = glove === 1 ? palm : blockerPalm;
  b.palmR = glove === 1 ? blockerPalm : palm;

  const hit: Vec3 =
    piece === "stick"
      ? [toe[0] - s * 0.17, toe[1], toe[2] + 0.064]
      : piece === "pad"
        ? padContact(x, h, lean)
        : piece === "glove"
          ? gloveCenter
          : piece === "blocker"
            ? impact
            : [lean * 0.8, h, 0.255];
  // The two-bone solver stops at full arm extension. Carry the shaft and
  // puck with the solved wrist instead of stretching either arm beyond it.
  const point = piece === "glove" ? hit : mix(hit, seal, cover);
  if (!read) return { body: b, crown, toe, hit: point };
  const joints = jointsOf(b);
  const blockJoint = s === 1 ? joints.hand_l : joints.hand_r;
  const catchJoint = s === 1 ? joints.hand_r : joints.hand_l;
  const shift = (base: Vec3, actual: Vec3, target: Vec3): Vec3 => [
    base[0] + actual[0] - target[0],
    base[1] + actual[1] - target[1],
    base[2] + actual[2] - target[2],
  ];
  const adjusted = piece === "blocker" ? shift(point, blockJoint, hand) : point;
  const corrected = mix(adjusted, shift(point, catchJoint, wrist), piece === "glove" ? 1 : cover);
  return { body: b, crown: shift(crown, blockJoint, hand), toe, hit: corrected };
}
