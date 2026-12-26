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
  raise?: number;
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
  raise = 0,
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
    ? [0.31, 0.97 + raise * 0.84, 0.23]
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
  return { body, toe, crown };
}
