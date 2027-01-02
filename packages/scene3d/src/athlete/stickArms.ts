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
  // Roll the steering forearm across the body on a close backhand. At
  // release the knob moves outside the hip and the palm opens again.
  const tuck = Math.min(1, Math.max(0, (side * x + 0.16) / 0.54));
  const reach = Math.min(1, Math.max(0, z - 0.23) * 2.6);
  const outside = Math.min(1, Math.max(0, side * knob[0] - 0.38) * 6);
  const across =
    -side *
    (upper
      ? 0.19 + 0.71 * tuck + (1 - tuck) * (0.24 * reach + 0.15 * outside)
      : 0.36 + (0.29 * Math.abs(y)) / span);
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
  // The solver projects the bend direction onto the plane normal to the
  // shoulder-to-wrist line. A pole opposite the grip approach keeps the
  // forearm in line with the glove. Bias out and down for rib clearance.
  const elbow: Vec3 = upper
    ? [side * (0.41 + 0.34 * tuck) - a, -0.39 - Math.max(-0.34, b), -0.08 - c]
    : [side * 0.29 - a, -0.2 - b, -0.1 - c];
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
