import type { Vec3 } from "@blipit/sports-core/stage";

export type Stroke = { tick: number; shot: boolean; heel: Vec3 };
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Time comes from the displayed play, so a replay, pause and frame drop all
 * retain the same contact frame. The disc only follows the blade until then. */
export function followThrough(stroke: Stroke | undefined, tick: number) {
  if (!stroke) return;
  const age = (tick - stroke.tick) / 5;
  const peak = stroke.shot ? 0.165 : 0.113;
  const end = stroke.shot ? 0.55 : 0.37;
  if (age < -0.2 || age >= end) return;
  const sweep = ease(age / peak);
  const relax = 1 - ease((age - peak) / (end - peak));
  return {
    heel: stroke.heel,
    contact: 1 - sweep,
    pressure: (stroke.shot ? 1 : 0.46) * ease(1 + age / 0.2) * relax,
    swing: (stroke.shot ? 1 : 0.42) * sweep * relax,
  };
}
