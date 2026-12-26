import type { BodyPose, Vec3 } from "@blipit/sports-core/stage";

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
  check: number;
  hand: "L" | "R";
  pose?: boolean;
  signal?: string;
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
  check,
  hand,
  pose,
  signal = "",
  fight,
  defend,
}: Stride) {
  const active = goalie ? pace * 0.24 : pace;
  const s = hand === "L" ? 1 : -1;
  const tilt = pose
    ? 0.06
    : official
      ? 0.1 + active * 0.29
      : goalie
        ? 0.37 - 0.09 * d
        : 0.25 + 0.24 * active + 0.12 * check;
  const drop = pose
    ? 0.98
    : official
      ? 0.945 - 0.075 * active
      : goalie
        ? 0.78 - 0.29 * d
        : 0.9 - 0.106 * active - 0.08 * check;
  const pelvis: Vec3 = [
    0.045 * active * Math.sin(t) - edge * 0.045,
    drop + 0.021 * Math.cos(t * 2) * active,
    -0.065,
  ];
  const stride = (k: number) => {
    const push = (0.5 + 0.5 * Math.cos(t) * k) * active;
    const recovery = Math.max(0, k * Math.sin(t)) * active;
    const position: Vec3 = [
      k * between((goalie ? 0.36 : pose ? 0.175 : 0.176) + 0.273 * push, 0.61, d),
      0.16 + 0.14 * recovery,
      -0.275 * push + 0.065 - 0.15 * d,
    ];
    const attitude: [number, number] = [
      k * (0.09 + 0.31 * push + 0.86 * d) + 0.27 * edge,
      0.36 * recovery,
    ];
    return { position, attitude };
  };
  const left = stride(1),
    right = stride(-1);
  const crown: Vec3 = goalie
    ? [s * 0.306, 0.906 - 0.23 * d, 0.46]
    : [-s * (0.082 - 0.086 * swing), drop + 0.26 + 0.07 * swing, 0.42 + 0.075 * swing];
  const toe: Vec3 = goalie
    ? [0.21 * s, 0.051, 0.78]
    : (blade ?? [
        s * (0.36 - 0.325 * swing + 0.071 * Math.sin(t)),
        0.045 + Math.max(0, swing) * 0.39,
        1.08 + 0.11 * swing,
      ]);
  const top = goalie ? crown : join(crown, toe, 0.025);
  const bottom = goalie ? crown : join(crown, toe, 0.325);
  const handL: Vec3 = official
    ? [0.31, 0.97, 0.23]
    : goalie && s === -1
      ? [0.435, 0.956 - 0.2 * d, 0.395]
      : s === 1
        ? bottom
        : top;
  const handR: Vec3 = official
    ? [-0.31, 0.97, 0.17]
    : goalie && s === 1
      ? [-0.435, 0.956 - 0.2 * d, 0.395]
      : s === -1
        ? bottom
        : top;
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
    handDirL: [-0.1, -0.35, 0.96],
    handDirR: [0.1, -0.35, 0.96],
    palmL: [-1, 0, 0],
    palmR: [1, 0, 0],
    kneeL: [0.1 + 0.58 * d, 0.02, 1],
    kneeR: [-0.1 - 0.58 * d, 0.02, 1],
    elbowL: [0.9, -0.58, -0.34],
    elbowR: [-0.9, -0.58, -0.34],
    footL: left.position,
    footRotL: left.attitude,
    footR: right.position,
    footRotR: right.attitude,
    gripL: 0.9,
    gripR: 0.9,
  };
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
  if (official && signal) signalCall(body, signal, t);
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
