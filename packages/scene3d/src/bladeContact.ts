import { puckShoulder } from "./puckModel";
import type { Player } from "@blipit/league";
import type { Vec3 } from "@blipit/sports-core/stage";

type Hand = Player["hand"];
const angle = 1.025;
const sin = Math.sin(angle),
  cos = Math.cos(angle);
const side = (hand: Hand) => (hand === "L" ? 1 : -1);

export const skaterBladeYaw = (hand: Hand) => side(hand) * angle;

// These are also the middle two loft rings of the actual blade, in metres.
// Their far face tapers toward the ice between the 45° and 90° vertices.
export const bladeExponent = 0.43;
export const middleBlade = [
  [0.077, 0.011, 0.032, 0.003],
  [0.159, 0.011, 0.034, 0.003, 0.003],
] as const;
const [start, end] = middleBlade;
const [, width, depth, drop, curve] = end;
const slope = curve / (end[0] - start[0]);
const normal = 1 / Math.hypot(1, slope);
const bevel = Math.SQRT1_2 ** bladeExponent;
const heelY = 0.039;
// Receive on the inside half of the taped face, leaving room to cup
// the puck with the curved toe and keep the heel outside the skates.
const station = 0.096;

/** Puck position in the skater's local metres. Height is the rig scale
 * (inches / 72). The puck stays regulation size while the equipment scales. */
export function skaterHeel(hand: Hand, puckX: number, puckZ: number, height: number): Vec3 {
  const radius = (puckShoulder.radius * 0.3048) / height;
  // Measure to the first full-radius ring below the bevel along the face normal.
  const below = heelY - drop - (puckShoulder.y * 0.3048) / height;
  const tape = width * (1 - ((1 - bevel) * below) / (depth * bevel));
  const across = (station - start[0]) * slope + tape + radius * normal;
  const along = station - radius * normal * slope;
  // The toe extends toward the shooting side and the puck rests on
  // its inside face. Invert that offset to locate the heel on the ice.
  return [
    Math.max(-1, Math.min(1, puckX - side(hand) * (along * sin - across * cos))),
    heelY,
    // On a tight turn the puck can run alongside the skate before the
    // body catches up. Allow the heel to follow onto the backhand.
    Math.max(-0.48, Math.min(1.49, puckZ - along * cos - across * sin)),
  ];
}
