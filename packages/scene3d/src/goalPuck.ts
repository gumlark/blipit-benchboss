import { approachResultTick, type Frame } from "@blipit/engine";

/** Continue from the frozen scoring-plane sample in feet. Recover time from
 * the restart countdown so a seek has the same position as live playback. */
export function goalPuck(f: Frame, frameTick: number) {
  const attempt = f.approach?.stage === "goal" ? f.approach : undefined;
  if (
    !attempt &&
    (!f.signal?.startsWith("Goal ·") ||
      !f.wait ||
      f.wait <= 4 ||
      (f.phase !== "faceoff" && f.phase !== "final"))
  )
    return;
  const t = attempt
    ? (f.tick - approachResultTick(attempt)) / 5
    : (20 - (f.wait ?? 20) - (frameTick - f.tick)) / 5;
  if (t < 0) return;
  const p = f.puck,
    sign = Math.sign(p.x) || 1;
  const z = Math.max(0, p.z);
  // High shots hit the sloping roof sooner. The mesh takes up the
  // horizontal speed quickly and releases the puck down the back panel.
  // A scored penalty attempt is already 1.55 feet inside the goal.
  const travel = Math.max(0.06, 89.125 + Math.max(0.66, 2.28 - z * 0.42) - Math.abs(p.x));
  const contact = travel / Math.max(12, Math.abs(p.vx));
  const flight = Math.min(contact, t);
  const top = Math.min(3.82, Math.max(0, z + p.vz * flight - 16.09 * flight * flight));
  const fall = Math.max(0, t - contact);
  const height = Math.max(0, top - 16.09 * fall * fall);
  const drift = Math.max(-2.6, Math.min(2.6, p.y + flight * p.vy));
  const penetration =
    (travel * flight) / contact + 0.22 * Math.sin(Math.min(1, fall / 0.15) * Math.PI);
  return { x: p.x + sign * penetration, y: 0.049 + height, z: drift };
}

export function heldByGoalie(f: Frame) {
  if (f.approach?.stage === "save") return f.tick >= approachResultTick(f.approach) + 0.45;
  return f.saveContact?.response === "freeze" && f.tick >= f.saveContact.tick + 0.45;
}
