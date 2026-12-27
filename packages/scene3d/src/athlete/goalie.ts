import { approachResultTick, type Actor, type Frame } from "@blipit/engine";
import { jointsOf, type BodyPose, type Vec3 } from "@blipit/sports-core/stage";
import { smooth } from "./shape";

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
};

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
  const cover = caught ? (record || result ? smooth((dt + 0.015) / 0.29) : 1) : 0;
  const drop = drive * blend(1, 0.29, smooth((y - 0.54) / 0.68));
  return { piece, x, y, front, drive, drop, contact, cover };
}

/** The catcher’s pocket opens toward +Z. Its local long axis follows the
 * fingers. The blocker stays on the handle while the paddle guards the ice. */
export function keeperPose(b: BodyPose, s: number, drop: number, read?: Read, blade?: Vec3) {
  const glove = -s,
    x = read?.x ?? 0,
    h = read?.y ?? 0,
    t = read?.drive ?? 0;
  const cover = (read?.cover ?? 0) * t;
  const piece = read?.piece;
  const lean = clamp(x * 0.29, -0.235, 0.235) * t;
  const stretch = Math.max(0, Math.abs(x) - 0.515) * t;
  const high = piece === "glove" || piece === "blocker" ? t : 0;
  b.pelvis = [
    b.pelvis[0] * (1 - drop) + lean,
    b.pelvis[1] - 0.049 * cover,
    b.pelvis[2] + 0.017 * drop,
  ];
  b.chestRot = [
    -lean * 0.4,
    b.chestRot[1] + 0.67 * cover + 0.11 * t * (1 - high),
    b.chestRot[2] * (1 - t) - lean * 0.97,
  ];
  b.headRot = [
    b.headRot[0] * (1 - t) + x * 0.48 * t,
    b.headRot[1] + (0.47 - 0.34 * h) * t - 0.19 * cover,
    -b.chestRot[2] * 0.5,
  ];
  b.footL = [
    b.footL[0] + lean + Math.max(0, Math.sign(x)) * stretch * 0.28,
    0.16 + 0.014 * (1 - drop) * t,
    b.footL[2],
  ];
  b.footR = [
    b.footR[0] + lean + Math.min(0, Math.sign(x)) * stretch * 0.28,
    0.16 + 0.014 * (1 - drop) * t,
    b.footR[2],
  ];
  b.kneeL = [0.14 - 0.735 * drop, 0.03 - 0.8 * drop, 1];
  b.kneeR = [-0.14 + 0.735 * drop, 0.03 - 0.8 * drop, 1];
  b.elbowL = [0.83, -0.69, -0.35];
  b.elbowR = [-0.83, -0.69, -0.35];

  const catchReach = piece === "glove" ? t : 0;
  const blockReach = piece === "blocker" ? t : 0;
  const low = piece === "pad" || piece === "stick" ? t : 0;
  const y = b.pelvis[1];
  const closed = clamp(x, -0.08, 0.08) + glove * 0.07;
  const gloveCenter = mix(
    mix(
      [glove * 0.49 + lean, y + 0.42 - 0.08 * low, 0.445],
      [x, Math.max(0.32, h), 0.455],
      catchReach,
    ),
    [closed, 0.105, 0.49],
    cover,
  );
  const dir: Vec3 = [
    glove * (0.54 + 0.18 * catchReach),
    0.842 - 0.19 * catchReach - 1.31 * cover,
    0.04 + 0.79 * cover,
  ];
  const length = Math.hypot(...dir);
  const wrist: Vec3 = [
    gloveCenter[0] - (0.146 * dir[0]) / length,
    gloveCenter[1] - (0.146 * dir[1]) / length + 0.068 * cover,
    gloveCenter[2] - (0.146 * dir[2]) / length - 0.069 * (1 - cover),
  ];
  const block = mix(
    [s * (0.357 - 0.066 * drop) + lean, y + 0.124 - 0.083 * low, 0.469],
    [x, h, 0.42],
    blockReach,
  );
  const crown: Vec3 = [block[0], block[1], block[2] - 0.028];
  const hand: Vec3 = [crown[0] - 0.006 * s, crown[1] + 0.057, crown[2] - 0.043];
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
    Math.max(0.052, crown[1] - 0.89),
    Math.max(reach, 0.445 + drop * 0.22),
  ];
  const blocker: Vec3 = [s * 0.04, -0.98, 0.17];
  const palm: Vec3 = [0, 0.03 - 0.98 * cover, 1 - 0.94 * cover];
  b.handL = glove === 1 ? wrist : hand;
  b.handR = glove === 1 ? hand : wrist;
  b.handDirL = glove === 1 ? dir : blocker;
  b.handDirR = glove === 1 ? blocker : dir;
  b.palmL = glove === 1 ? palm : [0, -0.02, -1];
  b.palmR = glove === 1 ? [0, -0.02, -1] : palm;

  const hit: Vec3 =
    piece === "stick"
      ? [toe[0] - s * 0.17, toe[1], toe[2] + 0.064]
      : piece === "pad"
        ? [clamp(x, lean - 0.68, lean + 0.68), clamp(h, 0.045, 0.263), 0.307]
        : piece === "glove"
          ? [gloveCenter[0], gloveCenter[1], gloveCenter[2] + 0.032]
          : piece === "blocker"
            ? [block[0], block[1], block[2] + 0.108]
            : [lean * 0.8, h, 0.255];
  // The two-bone solver stops at full arm extension. Carry the shaft and
  // puck with the solved wrist instead of stretching either arm beyond it.
  const point = mix(hit, [closed, 0.051, 0.487], cover);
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
