import type { Vec3 } from "@blipit/sports-core/stage";

// The shaft runs from knob to heel in the skater's local frame (+Z forward,
// +X anatomical left). Start with the arm approaching from behind the stick.
// Project out the shaft direction so the palm stays clear as the blade swings.
export function stickArm(side: number, upper: boolean, knob: Vec3, heel: Vec3, at: number) {
  const x = heel[0] - knob[0],
    y = heel[1] - knob[1],
    z = heel[2] - knob[2];
  const length = Math.hypot(x, y, z);
  // The first tangent runs across the projected shaft. The
  // second points forward. The heel is always below the knob, so this
  // basis stays continuous when a backhand sweeps through the midline.
  const span = Math.hypot(x, y);
  const tuck =
    Math.min(1, Math.max(0, (0.56 - heel[2]) * 2.1)) * Math.min(1, Math.max(0, side * heel[0] * 4));
  const across =
    -side *
    (upper
      ? 0.315 + 0.35 * tuck + 0.24 * Math.min(1, Math.max(0, z - 0.23) * 2.6)
      : 0.4 + (0.29 * Math.abs(y)) / span);
  const forward = Math.sqrt(1 - across * across);
  const a = (-y * across - (x * z * forward) / length) / span;
  const b = (x * across - (y * z * forward) / length) / span;
  const c = (span * forward) / length;
  const fingers: Vec3 = [a, b, c];
  // Each thumb leads toward the blade. Opposite hands put the palm of
  // the steering glove over the handle and the sliding glove underneath.
  const scale = -side / length;
  const palm: Vec3 = [(y * c - z * b) * scale, (z * a - x * c) * scale, (x * b - y * a) * scale];
  const wrist: Vec3 = [
    knob[0] + x * at - 0.086 * fingers[0],
    knob[1] + y * at - 0.086 * fingers[1],
    knob[2] + z * at - 0.086 * fingers[2],
  ];
  // Bend down and out on the player's own side. The upper arm hangs by
  // the ribs, the lower arm reaches further across the front of the hips.
  const flare = Math.min(1, Math.max(0, side * knob[0] - 0.28) * 4);
  const elbow: Vec3 = upper
    ? [
        side * (0.53 + 0.68 * flare + 0.47 * tuck),
        -1 + 2.09 * tuck,
        -0.33 - 0.47 * flare - 0.46 * tuck,
      ]
    : [side, -0.7, -0.49];
  return { wrist, elbow, fingers, palm };
}

export function stickArms(
  shot: number,
  knob: Vec3,
  heel: Vec3,
  grip: { upper: number; lower: number; loose?: number },
  swingArm?: Vec3,
) {
  const upper = stickArm(-shot, true, knob, heel, grip.upper);
  const lower = stickArm(shot, false, knob, heel, grip.lower);
  if (grip.loose && swingArm) {
    // Peel the sliding glove away to the outside before pumping the arm.
    const t = grip.loose;
    const blend = (from: Vec3, to: Vec3): Vec3 => [
      from[0] + t * (to[0] - from[0]),
      from[1] + t * (to[1] - from[1]),
      from[2] + t * (to[2] - from[2]),
    ];
    lower.wrist = blend(lower.wrist, swingArm);
    lower.elbow = blend(lower.elbow, [shot * 0.58, -0.58, -1]);
    lower.fingers = blend(lower.fingers, [-shot * 0.19, -0.59, 0.78]);
    lower.palm = blend(lower.palm, [-shot, 0, 0]);
  }
  const left = shot === 1 ? lower : upper;
  const right = shot === 1 ? upper : lower;
  return {
    handL: left.wrist,
    handR: right.wrist,
    handDirL: left.fingers,
    handDirR: right.fingers,
    palmL: left.palm,
    palmR: right.palm,
    elbowL: left.elbow,
    elbowR: right.elbow,
  };
}
