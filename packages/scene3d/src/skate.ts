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
  /** Heel at release and how much of the contact pose remains. */
  release?: { heel: Vec3; contact: number; pressure: number };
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
  faceoff?: { weight: number; depth: number };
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

// The power stroke ends at phase zero on the left and pi on the right.
// Recover on the inside, then set the blade down under the loaded hip. The
// other skate is already carrying weight before the returning heel lifts.
function skatingBoot(k: number, phase: number, push: number, turn: number, reverse: number) {
  const outward = k * Math.cos(phase);
  const returning = Math.max(0, k * Math.sin(phase));
  const extension = (0.5 + 0.5 * outward) ** 2 * push;
  const curl = returning * returning * push;
  const width = 0.213 - 0.097 * push + (0.367 - 0.118 * reverse) * extension - 0.055 * curl;
  // Backward C-cuts use most of the same lateral travel, with an almost
  // flat blade and the leg pressing forward rather than trailing the hip.
  const position: Vec3 = [
    k * width,
    0.16 + (0.175 - 0.16 * reverse) * curl,
    0.035 + (0.536 * reverse - 0.408) * extension + (0.112 - 0.17 * reverse) * curl,
  ];
  const attitude: [number, number] = [
    k * (0.09 + (0.44 - 0.78 * reverse) * extension - 0.12 * curl) + 0.29 * turn,
    (0.44 - 0.41 * reverse) * curl,
  ];
  return { position, attitude };
}

// A free stick sweeps forward on an arc. When handling the puck, its heel is
// fixed by the simulation instead. Slide the top hand across the body and let
// the shaft rise on a close carry, keeping the hands within reach.
function stickTargets(
  s: number,
  drop: number,
  lean: number,
  sweep: number,
  centre: number,
  swing: number,
  portrait: boolean,
  blade?: Vec3,
) {
  const length = 1.39;
  const z = 0.256 + lean * 0.212 - 0.038 * swing;
  if (blade) {
    const forward = limit((blade[2] - 0.64) * 1.7, 0, 1);
    const across = limit((blade[0] - centre) * 2.8, -1, 1);
    const reach = limit((Math.abs(blade[0] - centre) - 0.41) * 1.8 + forward, forward, 1);
    const topX = centre - (0.271 - 0.177 * reach) * across;
    const topZ = z + 0.027 - 0.105 * forward;
    const rise = Math.sqrt(
      Math.max(0, length ** 2 - (blade[0] - topX) ** 2 - (blade[2] - topZ) ** 2),
    );
    const crown: Vec3 = [
      topX,
      limit(blade[1] + rise, drop + 0.248 + 0.094 * reach, drop + 0.405),
      topZ,
    ];
    return { crown, toe: blade };
  }
  const side = s * (0.603 - 0.51 * swing) + sweep;
  const lift = 0.041 + 0.405 * swing;
  const y = drop + 0.253 + 0.087 * swing + 0.12 * Math.abs(centre);
  const width = Math.sqrt(Math.max(0, length ** 2 - (lift - y) ** 2 - 0.214 ** 2));
  const x = limit(-s * (0.177 - 0.096 * swing) + centre * 0.82, side - width, side + width);
  const crown: Vec3 = [x, y, z];
  const arc = Math.sqrt(Math.max(0, length ** 2 - (side - x) ** 2 - (lift - y) ** 2));
  const toe: Vec3 = [side, lift, z + (portrait ? 0.2 : arc)];
  return { crown, toe };
}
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
  release,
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
  faceoff,
  fight,
  defend,
}: Stride) {
  // A goalie lists the catching hand. The blocker holds the stick.
  const s = (hand === "L" ? 1 : -1) * (goalie ? -1 : 1);
  const active = pace * (goalie ? 0.23 : 1);
  const effort = official && draw ? 0 : active * limit(drive, 0, 1);
  const reverse = limit(backward, 0, 1);
  const skater = !goalie && !official && !seated && fight === undefined;
  const set = skater && faceoff ? faceoff.weight : 0;
  const power = skater && !pose ? Math.sqrt(Math.min(1, active * 1.42)) * drive * (2 - drive) : 0;
  const load = -(0.108 * Math.cos(t) + 0.081 * Math.sin(t)) * power;
  const carve = skater && !pose ? edge : 0;
  const tilt = seated
    ? 0.18
    : pose
      ? goalie
        ? 0.15
        : 0.224
      : official
        ? 0.1 + 0.28 * active
        : goalie
          ? 0.385 - 0.097 * d
          : between(
              0.432 + 0.17 * active + 0.113 * power + 0.09 * check - 0.116 * reverse,
              0.83,
              set,
            );
  const drop = seated
    ? 0.54
    : pose
      ? goalie
        ? 0.897
        : 0.935
      : official
        ? 0.945 - 0.075 * active
        : goalie
          ? 0.78 - 0.29 * d
          : between(
              0.862 - 0.053 * active - 0.022 * power - 0.06 * check + 0.02 * reverse,
              0.765,
              set,
            );
  const pelvis: Vec3 = [
    skater ? load + 0.042 * carve : 0.058 * effort * Math.sin(t) - edge * 0.045,
    drop + Math.cos(2 * t) * (skater ? 0.033 * power : 0.018 * effort),
    seated ? 0 : -0.07 - 0.034 * effort,
  ];
  const stride = (k: number) => {
    if (skater && !pose) {
      const boot = skatingBoot(k, t, power, carve, reverse);
      if (set) {
        boot.position = join(boot.position, [k * 0.302, 0.16, 0.103 * k * s], set);
        boot.attitude[1] *= 1 - set;
        boot.attitude[0] = between(boot.attitude[0], k * 0.31, set);
      }
      return boot;
    }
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
  const sweep = Math.sin(t) * (skater && !pose ? 0.112 * power : 0.054 * effort);
  const free = goalie
    ? { crown: [s * 0.323, drop + 0.166, 0.398] as Vec3, toe: [s * 0.219, 0.045, 0.797] as Vec3 }
    : stickTargets(s, drop, tilt, -sweep, load + 0.135 * carve, swing, !!pose, blade);
  // Continue from the actual point of release. A pass sweeps along the
  // ice, while a shot allows more lift and shoulder rotation.
  let stick = free;
  if (release && !blade && release.contact > 0) {
    const start = stickTargets(s, drop, tilt, -sweep, load + 0.135 * carve, 0, false, release.heel);
    stick = {
      toe: join(free.toe, start.toe, release.contact),
      crown: join(free.crown, start.crown, release.contact),
    };
  }
  // Set both blades just outside the landing puck. As soon as a skater
  // wins the draw, the live puck takes precedence over the presentation.
  const toe =
    set && faceoff && !blade
      ? join(stick.toe, [s * 0.179, 0.039, faceoff.depth - 0.218], set)
      : stick.toe;
  const crown = set ? join(stick.crown, [-s * 0.438, 1.153, 0.332], set) : stick.crown;
  const reach = Math.hypot(toe[0] - crown[0], toe[1] - crown[1], toe[2] - crown[2]);
  // The butt stays in the steering glove. The lower glove slides up as
  // the blade reaches away, then braces farther down for a draw or shot.
  const extension = limit((Math.hypot(toe[0], toe[2]) - 0.65) / 0.58, 0, 1);
  const pressure = release?.pressure ?? swing;
  const gap = pose
    ? 0.327
    : between(0.353 - 0.097 * extension + 0.082 * pressure - 0.033 * check, 0.455, set);
  const grip = { upper: 0.036 / reach, lower: limit((0.036 + gap) / reach, 0.15, 0.37) };
  const top = join(crown, toe, grip.upper);
  const lower = join(crown, toe, grip.lower);
  const wrist = (k: number): Vec3 => {
    if (seated) return [k * 0.221, 0.658, 0.35];
    if (official)
      return [k * (0.28 + 0.066 * effort), drop + 0.084 + k * sweep, 0.154 + k * sweep * 2];
    if (goalie && s !== k) return [k * 0.424, drop + 0.292 + 0.07 * d, 0.362];
    const [x, y, z] = goalie ? crown : k === s ? lower : top;
    if (goalie) return [x + k * 0.02, y + 0.063, z - 0.057];
    // Project the wrist behind the palm, normal to the handle. A fixed
    // world-space offset can run straight along the shaft on a high shot.
    const dx = (toe[0] - crown[0]) / reach;
    const dy = (toe[1] - crown[1]) / reach;
    const dz = (toe[2] - crown[2]) / reach;
    const parallel = k * 0.68 * dx + 0.31 * dy - dz;
    const u = k * 0.68 - dx * parallel,
      v = 0.31 - dy * parallel,
      w = -1 - dz * parallel;
    const radius = 0.086 / Math.max(0.001, Math.hypot(u, v, w));
    return [x + radius * u, y + radius * v, z + radius * w];
  };
  const handL = wrist(1),
    handR = wrist(-1);
  const body: BodyPose = {
    pelvis,
    pelvisRot: [0.02 * edge + 0.09 * power * Math.cos(t), tilt * 0.25, 0.09 * edge - 0.17 * carve],
    chestRot: [
      s * (0.17 - 0.41 * swing - 0.36 * set) * (official || goalie || pose ? 0 : 1) -
        0.15 * power * Math.cos(t),
      tilt * 0.75,
      0.16 * edge - 0.314 * carve - 0.03 * swing,
    ],
    headRot: [
      limit(aim, -0.83, 0.83),
      -0.86 * tilt + 0.035 + 0.396 * set,
      -0.08 * edge + 0.205 * carve,
    ],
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
    elbowL: skater ? [0.54, -0.93, -0.52] : [0.9, -0.58, -0.34],
    elbowR: skater ? [-0.54, -0.93, -0.52] : [-0.9, -0.58, -0.34],
    footL: left.position,
    footRotL: left.attitude,
    footR: right.position,
    footRotR: right.attitude,
    gripL: official ? 0.23 : 0.93,
    gripR: official ? 0.23 : 0.93,
  };
  if (goalie && !seated) return { ...keeperPose(body, s, d, save, blade), grip };
  if (fight !== undefined) {
    // The supporting hand stays on the sweater. The other arm strikes and retracts
    // while weight transfers between skates. Both bodies settle as the crew arrives.
    const h = hand === "R" ? -1 : 1;
    const engage = limit(fight * 3, 0, 1) * limit((4 - fight) * 2.2, 0, 1);
    const cycle = 2 * Math.PI * (fight * 1.24 + (defend ? 0.46 : 0));
    const punch = Math.pow(Math.max(0, Math.sin(cycle)), 3) * engage;
    const duck = Math.max(0, -Math.sin(cycle)) * engage;
    body.pelvis = [0.065 * h * duck, 0.91 - 0.095 * duck, -0.05 + 0.07 * punch];
    body.footRotR = [-0.24, 0];
    body.footRotL = [0.24, 0];
    body.footR = [-0.28, 0.16, -h * 0.16];
    body.footL = [0.28, 0.16, h * 0.16];
    body.chestRot = [h * (0.24 - 0.72 * punch), 0.08 + 0.24 * duck, -h * 0.12 * duck];
    body.headRot = [-h * (0.18 - 0.33 * punch), -0.035 + 0.06 * duck, 0.06 * h * duck];
    const striking: Vec3 = [
      h * (0.24 - 0.15 * punch),
      1.35 + 0.12 * engage - 0.1 * duck + 0.09 * punch,
      0.24 + 0.41 * punch,
    ];
    const sweaterGrip: Vec3 = [-h * 0.17, 1.32 - 0.12 * duck, 0.39 + 0.17 * engage];
    body.handL = h === 1 ? striking : sweaterGrip;
    body.handR = h === 1 ? sweaterGrip : striking;
    body.handDirL = [0, 0.14, 1];
    body.handDirR = [0, 0.14, 1];
    // Dropped sticks rest beside each pair, out of the path of their skates.
    return { body, grip, crown: [-0.79, 0.04, -0.46] as Vec3, toe: [0.57, 0.04, -0.67] as Vec3 };
  }
  if (official && draw) releasePose(body, draw);
  else if (official && signal) signalCall(body, signal, t);
  return { body, toe, crown, grip };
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
