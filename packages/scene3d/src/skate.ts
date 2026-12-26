import { releasePose, type PuckDrop } from "./puckDrop";
import type { BodyPose, Vec3 } from "@blipit/sports-core/stage";
import { keeperPose, type Read } from "./athlete/goalie";

export type Stride = {
  t: number;
  pace: number;
  yaw: number;
  edge: number;
  aim: number;
  swing: number;
  blade?: Vec3;
  goalie: boolean;
  official: boolean;
  butterfly: number;
  save?: Read;
  check: number;
  hand: "L" | "R";
  pose?: boolean;
  seated?: boolean;
  backward?: number;
  drive?: number;
  signal?: string;
  drop?: PuckDrop;
  fight?: number;
  defend?: boolean;
};
export const limit = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b));
const between = (a: number, b: number, p: number) => a + (b - a) * p;
const join = (a: Vec3, b: Vec3, p: number): Vec3 => [
  between(a[0], b[0], p),
  between(a[1], b[1], p),
  between(a[2], b[2], p),
];
/**
 * Angles relative to the athlete, forward +Z, scale in metres. Phase comes from distance travelled.
 * Inside leg holds the carve while the other pushes away. The recovering blade lifts at the heel.
 */
export function skating({
  t,
  pace,
  edge,
  aim,
  swing,
  blade,
  goalie,
  official,
  butterfly: d,
  save,
  check,
  hand,
  pose,
  seated = false,
  backward = 0,
  drive = 1,
  signal = "",
  drop: draw,
  fight,
  defend,
}: Stride) {
  // A goalie lists the catching hand. The blocker holds the stick.
  const s = (hand === "L" ? 1 : -1) * (goalie ? -1 : 1);
  const active = pace * (goalie ? 0.23 : 1);
  const effort = active * limit(drive, 0, 1);
  const reverse = limit(backward, 0, 1);
  const tilt = seated
    ? 0.18
    : pose
      ? goalie
        ? 0.15
        : 0.142
      : official
        ? 0.1 + 0.28 * active
        : goalie
          ? 0.385 - 0.097 * d
          : 0.28 + 0.245 * active + 0.1 * check - 0.075 * reverse;
  const drop = seated
    ? 0.54
    : pose
      ? goalie
        ? 0.897
        : 0.92
      : official
        ? 0.945 - 0.075 * active
        : goalie
          ? 0.78 - 0.29 * d
          : 0.881 - 0.098 * active - 0.07 * check + 0.023 * reverse;
  const pelvis: Vec3 = [
    0.058 * effort * Math.sin(t) - edge * 0.045,
    drop + 0.022 * Math.cos(2 * t) * effort,
    seated ? 0 : -0.07 - 0.034 * effort,
  ];
  const stride = (k: number) => {
    const extension = (0.5 + 0.5 * Math.cos(t) * k) * effort;
    const recovery = Math.max(0, k * Math.sin(t)) * effort;
    // Forward strides push back on an edge. Backwards cuts keep both feet
    // under load, driving a shallow, alternating C through the ice.
    const position: Vec3 = [
      k *
        ((seated ? 0.196 : goalie ? 0.34 : pose ? 0.202 : 0.194) +
          (0.246 - 0.055 * reverse) * extension +
          0.255 * d),
      0.16 + (0.135 - 0.118 * reverse) * recovery,
      seated
        ? 0.393
        : pose
          ? 0.05 + 0.069 * k * s
          : 0.037 + (0.372 * reverse - 0.31) * extension + 0.068 * recovery - 0.147 * d,
    ];
    const attitude: [number, number] = [
      k * (0.12 + (0.31 - 0.58 * reverse) * extension + 0.86 * d) + 0.27 * edge,
      (0.32 - 0.28 * reverse) * recovery,
    ];
    return { position, attitude };
  };
  const left = stride(1),
    right = stride(-1);
  const sweep = 0.054 * Math.sin(t) * effort;
  const crossBody = blade ? limit((0.4 - s * blade[0]) * 0.6, 0, 1) : 0;
  const extended = blade ? limit((blade[2] - 0.58) * 1.32, 0, 1) : 0;
  const crown: Vec3 = goalie
    ? [s * 0.323, drop + 0.166, 0.398]
    : [
        -s * (0.22 - 0.135 * swing - 0.235 * crossBody) + sweep * 0.4,
        drop + 0.294 + 0.06 * swing + 0.092 * extended + 0.055 * crossBody,
        0.192 + 0.29 * tilt + 0.064 * swing - 0.098 * extended,
      ];
  const toe: Vec3 = goalie
    ? [s * 0.219, 0.045, 0.797]
    : (blade ?? [
        s * ((pose ? 0.667 : 0.615) - 0.478 * swing) + sweep,
        0.041 + Math.max(0, swing) * 0.39,
        (pose ? 0.421 : 0.865) + 0.084 * swing,
      ]);
  // A hand target is at the wrist, while the shaft passes through the palm.
  // Offset back from each grip and slide the lower hand up on a long reach.
  const top = join(crown, toe, 0.026);
  const reach = Math.hypot(toe[0] - crown[0], toe[1] - crown[1], toe[2] - crown[2]);
  const lower = join(crown, toe, limit(0.363 / reach, 0.168, 0.267));
  const wrist = (k: number): Vec3 => {
    if (seated) return [k * 0.221, 0.658, 0.35];
    if (official)
      return [k * (0.28 + 0.066 * effort), drop + 0.084 + k * sweep, 0.154 + k * sweep * 2];
    if (goalie && s !== k) return [k * 0.424, drop + 0.292 + 0.07 * d, 0.362];
    const [x, y, z] = goalie ? crown : k === s ? lower : top;
    return [x + k * 0.02, y + 0.063, z - 0.057];
  };
  const handL = wrist(1),
    handR = wrist(-1);
  const body: BodyPose = {
    pelvis,
    pelvisRot: [0.02 * edge, tilt * 0.25, 0.09 * edge],
    chestRot: [
      s * (0.17 - 0.32 * swing) * (official || goalie || pose ? 0 : 1),
      tilt * 0.75,
      0.16 * edge - 0.03 * swing,
    ],
    headRot: [limit(aim, -0.83, 0.83), -0.86 * tilt + 0.035, -0.08 * edge],
    handL,
    handR,
    handDirL: goalie ? (s === 1 ? [0.18, -0.95, 0.21] : [0.63, 0.75, 0.25]) : [-0.24, -0.74, 0.67],
    handDirR: goalie
      ? s === -1
        ? [-0.18, -0.95, 0.21]
        : [-0.63, 0.75, 0.25]
      : [0.24, -0.74, 0.67],
    palmL: goalie ? [0, 0.1, -s] : [-1, 0, 0],
    palmR: goalie ? [0, 0.1, s] : [1, 0, 0],
    // Butterfly rotation brings the knees down and inward while the skates
    // flare behind them. The shin pads close the gap along the surface.
    kneeL: [0.1 - 0.68 * d, 0.02 - 0.78 * d, 1 - 0.06 * d],
    kneeR: [-0.1 + 0.68 * d, 0.02 - 0.78 * d, 1 - 0.06 * d],
    elbowL: [0.9, -0.58, -0.34],
    elbowR: [-0.9, -0.58, -0.34],
    footL: left.position,
    footRotL: left.attitude,
    footR: right.position,
    footRotR: right.attitude,
    gripL: official ? 0.23 : 0.93,
    gripR: official ? 0.23 : 0.93,
  };
  if (goalie && !seated) return keeperPose(body, s, d, save, blade);
  if (fight !== undefined) {
    // The supporting hand stays on the sweater. The other arm strikes and retracts
    // while weight transfers between skates. Both bodies settle as the crew arrives.
    const h = hand === "R" ? -1 : 1;
    const engage = limit(fight * 3, 0, 1) * limit((4 - fight) * 2.2, 0, 1);
    const cycle = 2 * Math.PI * (fight * 1.24 + (defend ? 0.46 : 0));
    const punch = Math.pow(Math.max(0, Math.sin(cycle)), 3) * engage;
    const duck = Math.max(0, -Math.sin(cycle)) * engage;
    body.pelvis = [0.065 * h * duck, 0.91 - 0.095 * duck, -0.05 + 0.07 * punch];
    body.footR = [-0.28, 0.16, -h * 0.16];
    body.footL = [0.28, 0.16, h * 0.16];
    body.chestRot = [h * (0.24 - 0.72 * punch), 0.08 + 0.24 * duck, -h * 0.12 * duck];
    body.headRot = [-h * (0.18 - 0.33 * punch), -0.035 + 0.06 * duck, 0.06 * h * duck];
    const striking: Vec3 = [
      h * (0.24 - 0.15 * punch),
      1.35 + 0.12 * engage - 0.1 * duck + 0.09 * punch,
      0.24 + 0.41 * punch,
    ];
    const grip: Vec3 = [-h * 0.17, 1.32 - 0.12 * duck, 0.39 + 0.17 * engage];
    body.handL = h === 1 ? striking : grip;
    body.handR = h === 1 ? grip : striking;
    body.handDirL = [0, 0.14, 1];
    body.handDirR = [0, 0.14, 1];
    // Dropped sticks rest beside each pair, out of the path of their skates.
    return { body, crown: [-0.79, 0.04, -0.46] as Vec3, toe: [0.57, 0.04, -0.67] as Vec3 };
  }
  if (official && draw) releasePose(body, draw);
  else if (official && signal) signalCall(body, signal, t);
  return { body, toe, crown };
}

// Rule 29. A raised arm is held for the entire delay. The whistle switches to
// the actual call, using the same arm targets for either skating direction.
function signalCall(b: BodyPose, reason: string, t: number) {
  const wave = 0.5 + 0.5 * Math.sin(t);
  if (/^Delayed ·|^Delayed offside|^Possible icing/.test(reason)) {
    b.handL = [0.23, 2.1, 0.04];
    b.handDirL = [0, 1, 0];
    b.gripL = 0;
  } else if (/^Goal ·|^Offside/.test(reason)) {
    b.handL = [0.21, 1.28, 0.73];
    b.handDirL = [0, -0.28, 1];
    b.gripL = 0;
  } else if (/Icing|interference/i.test(reason)) {
    b.handL = [-0.13, 1.48, 0.37];
    b.handR = [0.11, 1.48, 0.26];
  } else if (/Hooking/.test(reason)) {
    b.handL = [0.14, 1.16 + 0.18 * wave, 0.36 + 0.28 * wave];
    b.handR = [-0.14, 1.14 + 0.18 * wave, 0.34 + 0.28 * wave];
  } else if (/Cross-checking|Checking from behind/.test(reason)) {
    b.handL = [0.24, 1.39, 0.38 + 0.24 * wave];
    b.handR = [-0.24, 1.39, 0.38 + 0.24 * wave];
  } else if (/Holding/.test(reason)) {
    b.handL = [-0.04, 1.25, 0.32];
    b.handR = [0.02, 1.29, 0.4];
  } else if (/Tripping|Clipping/.test(reason)) {
    b.handL = [0.22, 0.86, 0.13 * wave];
    b.chestRot = [b.chestRot[0], 0.22, b.chestRot[2]];
  } else if (/Roughing/.test(reason)) {
    b.handL = [0.82, 1.43, 0.12];
    b.handDirL = [1, 0, 0];
  } else if (/Slashing|Elbowing|Boarding/.test(reason)) {
    b.handL = [-0.12, 1.25 + 0.18 * wave, 0.34];
    b.handR = [0.11, 1.23, 0.34];
  } else if (/High stick/.test(reason)) {
    b.handL = [0.28, 1.83, 0.37];
    b.handR = [0.13, 1.46, 0.36];
  } else if (/Penalty shot/.test(reason)) {
    b.handL = [0.02, 1.9, 0.22];
    b.handR = [-0.02, 1.9, 0.22];
  } else if (/Misconduct|Too many men/.test(reason)) {
    b.handL = [0.22, 1.04, 0.03];
    b.handR = [-0.22, 1.04, 0.03];
  } else if (/Fighting/.test(reason)) {
    b.handL = [0.25, 1.26, 0.52];
    b.handR = [-0.25, 1.26, 0.52];
    b.gripL = b.gripR = 0;
  } else if (/Covered|Puck tied|Hand pass/.test(reason)) {
    b.handL = [0.06, 1.59, 0.25];
  }
}
