import { releasePose, type PuckDrop } from "./puckDrop";
import type { BodyPose, Vec3 } from "@blipit/sports-core/stage";
import { stickArms } from "./athlete/stickArms";
import { keeperPose, type Read } from "./athlete/goalie";

export type Stride = {
  t: number;
  pace: number;
  yaw: number;
  edge: number;
  aim: number;
  swing: number;
  blade?: Vec3;
  /** Guide-arm release, defensive reach and puck direction across the body. */
  support?: { loose: number; reach: number; lane: number; control?: number };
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

// Solve from the ice up on a carry. The match puck determines the heel.
// Shift the weight onto the outside skate for a close forehand instead of
// dragging both fists over the disc. Leave room for a crossing backhand.
function stickTargets(
  s: number,
  drop: number,
  lean: number,
  sweep: number,
  centre: number,
  swing: number,
  loose: number,
  reach: number,
  lane: number,
  blade?: Vec3,
) {
  const length = 1.39;
  const z = 0.325 + lean * 0.218;
  if (blade) {
    const forward = limit((blade[2] - 0.64) * 1.7, 0, 1);
    const across = s * blade[0];
    const sweepWidth = 0.56 - 0.23 * limit((blade[2] - 0.4) / 0.25, 0, 1);
    const forehand = limit(1 + (across - 0.21) / sweepWidth, 0, 1);
    const close = forehand * limit((0.64 - across) / 0.32, 0, 1) * (1 - forward);
    // Make room for a close backhand by moving the weight off the puck
    // and drawing the leading skate under the hips.
    const tuck = limit((0.53 - blade[2]) / 0.45, 0, 1) * limit((-across - 0.08) / 0.16, 0, 1);
    const shift = s * ((0.27 - 0.095 * limit((-across - 0.31) / 0.28, 0, 1)) * tuck - 0.17 * close);
    const inside = centre + s * (0.019 + 0.222 * tuck);
    // As the puck moves out in front, bring the knob with the shoulder.
    // Otherwise the guide runs out of reach on the inside of a carve.
    const outFront = limit((blade[2] - 0.4) / 0.13, 0, 1);
    const outside =
      shift + centre * (0.41 + 0.38 * outFront) - s * (0.342 - 0.055 * outFront - 0.04 * forward);
    const topX = between(inside, outside, forehand);
    const topZ = z - 0.14 * tuck + 0.055 + 0.021 * forehand - 0.064 * outFront - 0.026 * forward;
    const rise = Math.sqrt(
      Math.max(0, length ** 2 - (blade[0] - topX) ** 2 - (blade[2] - topZ) ** 2),
    );
    const crown: Vec3 = [
      topX,
      limit(
        blade[1] + rise,
        drop + 0.222 + 0.084 * forward + 0.025 * tuck,
        drop + 0.271 + 0.086 * forward + 0.025 * tuck,
      ),
      topZ,
    ];
    return { crown, toe: blade, shift, tuck };
  }

  // With one hand the shaft can point out into the lane. With two, sweep
  // it diagonally across the hips, driving the blade forward on release.
  const stride = s * sweep;
  const lift = 0.039 + 0.405 * swing + loose * (1 - reach) * (0.11 + 0.65 * stride);
  const height =
    drop +
    0.243 +
    0.211 * swing +
    0.11 * Math.abs(centre) +
    loose * (0.034 - 0.053 * reach - 0.38 * stride);
  const upright = limit((0.43 - lean) / 0.2, 0, 1);
  const offset = -s * (0.266 - 0.062 * upright - 0.041 * swing - loose * (0.117 + 0.04 * reach));
  const crown: Vec3 = [
    centre * 0.78 + offset,
    height,
    z + loose * (0.06 + 0.066 * reach - 0.78 * stride),
  ];
  const radius = Math.sqrt(length ** 2 - (height - lift) ** 2);
  const hold = s * (1.22 - 0.82 * swing + 0.94 * stride);
  const steer = s * (0.46 - 0.35 * reach) + lane * (0.29 + 0.5 * reach) + sweep;
  const arc = between(hold, steer, loose);
  // Keep the two-handed sweep centered even as the weight transfers.
  // Leave the one-handed probe and the shot free to follow the hips.
  const track = 1 - (1 - loose) * (1 - swing);
  const target = offset + Math.sin(arc) * radius + centre * 0.78 * track;
  const width = 0.98 * radius;
  const x = limit(target, crown[0] - width, crown[0] + width);
  const toe: Vec3 = [x, lift, crown[2] + Math.sqrt(radius ** 2 - (x - crown[0]) ** 2)];
  return { crown, toe, shift: 0, tuck: 0 };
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
  support,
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
  let pelvis: Vec3 = [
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
  const control = blade ? (set || release ? 1 : (support?.control ?? 1)) : 0;
  const available = skater && !pose && !release && !set;
  const loose = available && support ? support.loose * (1 - control) : 0;
  const probe = support?.reach ?? 0;
  const free = goalie
    ? {
        crown: [s * 0.323, drop + 0.166, 0.398] as Vec3,
        toe: [s * 0.219, 0.045, 0.797] as Vec3,
        shift: 0,
        tuck: 0,
      }
    : stickTargets(
        s,
        drop,
        tilt,
        -sweep,
        load + 0.135 * carve,
        swing,
        loose,
        probe,
        support?.lane ?? 0,
        control === 1 ? blade : undefined,
      );
  // Continue from the actual point of release. A pass sweeps along the
  // ice, while a shot allows more lift and shoulder rotation.
  let stick = free;
  const weight = blade ? control : (release?.contact ?? 0);
  const heel = blade ?? release?.heel;
  if (skater && heel && weight > 0 && (!blade || weight < 1)) {
    const contact = stickTargets(s, drop, tilt, -sweep, load + 0.135 * carve, 0, 0, 0, 0, heel);
    const crown = join(free.crown, contact.crown, weight);
    const toe = join(free.toe, contact.toe, weight);
    // Sweep around the skates on reception. A straight chord across the
    // body collapses the shaft when the puck crosses from the far side.
    const bow = blade ? Math.min(0.48, Math.abs(contact.toe[0] - free.toe[0]) * 0.42) : 0;
    stick = {
      tuck: contact.tuck * weight,
      shift: contact.shift * weight,
      toe: bow ? [toe[0], toe[1], toe[2] + 4 * weight * (1 - weight) * bow] : toe,
      crown,
    };
  }
  if (stick.shift || stick.tuck) {
    const shift = ([x, y, z]: Vec3): Vec3 => [x + stick.shift, y, z - 0.14 * stick.tuck];
    pelvis = shift(pelvis);
    left.position = shift(left.position);
    right.position = shift(right.position);
  }
  // Set both blades just outside the landing puck. As soon as a skater
  // wins the draw, the live puck takes precedence over the presentation.
  const toe =
    set && faceoff && !blade
      ? join(stick.toe, [-s * 0.179, 0.039, faceoff.depth - 0.218], set)
      : stick.toe;
  const crown = set ? join(stick.crown, [-s * 0.294, 1.068, 0.494], set) : stick.crown;
  const reach = Math.hypot(toe[0] - crown[0], toe[1] - crown[1], toe[2] - crown[2]);
  // The butt stays in the steering glove. The lower glove slides up as
  // the blade reaches away, then braces farther down for a draw or shot.
  const extension = limit((Math.hypot(toe[0], toe[2]) - 0.65) / 0.58, 0, 1);
  const pressure = release?.pressure ?? swing;
  const backhand = limit((-s * toe[0] - 0.04) / 0.38, 0, 1);
  // Slide the guide up before the shaft stands upright in front of
  // the hips. A wide shooting grip here would lock the elbow straight.
  const crossover = limit((0.79 - s * (toe[0] - crown[0])) / 0.52, 0, 1) * weight;
  const gap = pose
    ? 0.327
    : between(
        Math.max(
          0.24,
          0.422 -
            0.196 * Math.max(backhand, crossover) -
            0.181 * extension +
            0.072 * pressure -
            0.033 * check,
        ),
        0.455,
        set,
      );
  const grip = {
    loose,
    upper: 0.036 / reach,
    lower: limit((0.036 + gap) / reach, 0.15, between(0.43, 0.48, set)),
  };
  // Officials, goalies and seated players have their own arm poses.
  const freeWrist = (k: number): Vec3 =>
    seated
      ? [k * 0.221, 0.658, 0.35]
      : [k * (0.28 + 0.066 * effort), drop + 0.084 + k * sweep, 0.154 + k * sweep * 2];
  const swingArm: Vec3 = [
    pelvis[0] + s * (0.384 + 0.084 * probe),
    drop + 0.076 + Math.abs(sweep) - 0.035 * probe,
    0.214 + s * sweep * 1.64 * (1 - probe) + 0.04 * probe,
  ];
  const arms = skater ? stickArms(s, crown, toe, grip, swingArm) : undefined;
  const idleHand = (side: number): Vec3 => {
    if (!goalie) return [-0.24 * side, -0.74, 0.67];
    return side === s ? [0.18 * side, -0.95, 0.21] : [0.63 * side, 0.75, 0.25];
  };
  const body: BodyPose = {
    pelvis,
    pelvisRot: [0.02 * edge + 0.09 * power * Math.cos(t), tilt * 0.25, 0.09 * edge - 0.17 * carve],
    chestRot: [
      (skater ? -s * (0.13 + 0.22 * swing + 0.16 * set) : 0) - 0.15 * power * Math.cos(t),
      tilt * 0.75,
      0.16 * edge - 0.314 * carve - 0.03 * swing - (skater ? s * (0.085 + 0.073 * pressure) : 0),
    ],
    headRot: [
      limit(aim, -0.83, 0.83),
      -0.86 * tilt + 0.035 + 0.396 * set,
      -0.08 * edge + 0.205 * carve,
    ],
    handL: arms?.handL ?? freeWrist(1),
    handR: arms?.handR ?? freeWrist(-1),
    handDirL: arms?.handDirL ?? idleHand(1),
    handDirR: arms?.handDirR ?? idleHand(-1),
    palmL: arms?.palmL ?? (goalie ? [0, 0.1, -s] : [-1, 0, 0]),
    palmR: arms?.palmR ?? (goalie ? [0, 0.1, s] : [1, 0, 0]),
    // Butterfly rotation brings the knees down and inward while the skates
    // flare behind them. The shin pads close the gap along the surface.
    kneeL: [0.1 - 0.68 * d - (s < 0 ? 0.12 * stick.tuck : 0), 0.02 - 0.78 * d, 1 - 0.06 * d],
    kneeR: [-0.1 + 0.68 * d + (s > 0 ? 0.12 * stick.tuck : 0), 0.02 - 0.78 * d, 1 - 0.06 * d],
    elbowL: arms?.elbowL ?? [0.9, -0.58, -0.34],
    elbowR: arms?.elbowR ?? [-0.9, -0.58, -0.34],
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
