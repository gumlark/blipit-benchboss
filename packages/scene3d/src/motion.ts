import type { Actor, Frame } from "@blipit/engine";
import { limit } from "./skate";
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const end = (a: Actor, f: Frame) =>
  (a.side + (f.approach?.kind === "shootout" ? 1 : f.period)) % 2 ? 1 : -1;
export const strideState = (i: number) => ({
  yaw: 0,
  backward: 0,
  drive: 0,
  speed: 0,
  edge: 0,
  draw: 0,
  gait: i * 1.43,
});
type Motion = ReturnType<typeof strideState>;
/** Orient hips separately from velocity. In retreat, defenders keep the play in sight.
 * Use simulated seconds so changing replay speed doesn't shorten strides. */
export function orient(
  m: Motion,
  a: Actor,
  f: Frame,
  seconds: number,
  snap: boolean,
  lockYaw?: number,
) {
  const p = f.puck,
    dx = p.x - a.x,
    dz = p.y - a.y,
    range = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz),
    travel = Math.atan2(a.vx, a.vy),
    speed = Math.hypot(a.vx, a.vy);
  const goalie = a.slot >= 18 && a.i < 40,
    official = a.i >= 40;
  const bench = a.action === "bench",
    possession = p.owner === a.i,
    front = (end(a, f) * Math.PI) / 2;
  const defending = p.owner < 0 || p.owner >= 20 !== (a.side === 1);
  const backwards =
    !possession &&
    !bench &&
    a.action !== "change" &&
    (official || goalie || (defending && a.slot >= 12) || (a.action === "glide" && range < 18)) &&
    Math.cos(travel - bearing) < (m.backward > 0.42 ? -0.18 : -0.53) &&
    speed > 0.65;
  let face = travel;
  if (bench) face = a.y > 0 ? Math.PI : 0;
  else if (a.action === "faceoff") face = front;
  else if (
    goalie &&
    f.approach?.goalie === a.i &&
    (f.approach.stage === "goal" || f.approach.stage === "save")
  )
    face = front;
  else if (goalie && a.action === "track") face = front + limit(angle(bearing - front), -1, 1);
  else if (possession && !goalie && range < 3) {
    // The puck sits on the forehand. Pointing the chest straight at it
    // makes a rushing skater travel diagonally with a vertical shaft.
    const ahead = speed < 1.6 ? front : travel;
    face = bearing + limit(angle(ahead - bearing), -0.62, 0.62);
  } else if (speed < 1.6 || backwards) face = bearing;
  else if (!possession && speed < 16)
    face += limit(angle(bearing - travel), -0.58, 0.58) * (1 - speed / 24);
  if (lockYaw !== undefined) face = lockYaw;
  const change = angle(face - m.yaw);
  const adapt = (v: number, target: number, rate: number) =>
    snap ? target : v + (target - v) * (1 - Math.exp(-seconds * rate));
  // A hard cut takes longer than a glance. Hold the same lead foot through a turn.
  const cap = speed > 12 ? 5.4 : 8.5;
  m.yaw = snap
    ? face
    : angle(m.yaw + limit(change * (1 - Math.exp(-seconds * 13)), -cap * seconds, cap * seconds));
  m.backward = adapt(m.backward, Number(backwards), 9);
  // Only the two skaters facing each other at the dot take the low draw
  // stance. Line substitutions can put any dressed skater in that role.
  const atDot = a.action === "faceoff" && !goalie && !official && range < 2.5;
  m.draw = adapt(m.draw, Number(atDot), 14);
  m.edge = adapt(m.edge, limit(change, -1, 1) * limit(speed / 16, 0, 1), 8);
  const acceleration = seconds > 0 ? (speed - m.speed) / seconds : 0;
  const drive =
    a.action === "glide" || acceleration < -5
      ? 0.09
      : speed < 1
        ? 0.04
        : limit(0.62 + acceleration * 0.046 + 0.17 * Math.sin(m.gait * 0.37), 0.28, 1);
  m.drive = adapt(m.drive, drive, 7);
  if (!bench && !snap) {
    // Shorter accelerating steps on the first few feet, then full strokes.
    // Keep both runners on the ice while coasting through a hard turn.
    const pushOff = goalie || official ? 0 : 2.8 * m.drive * limit(1 - speed / 16, 0, 1);
    m.gait += seconds * ((m.speed + speed) * 0.228 * (0.43 + 0.57 * m.drive) + pushOff);
  }
  m.speed = speed;
  return angle(bearing - m.yaw);
}

export function benchPlaces(f: Frame, places: Map<number, number>) {
  const away = new Set([
    ...f.players.map((a) => a.i),
    ...(f.penalized ?? []),
    ...(f.ejected ?? []),
  ]);
  for (const i of places.keys()) if (away.has(i)) places.delete(i);
  for (const offset of [0, 20]) {
    const free = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    for (const [i, place] of places) if (i >= offset && i < offset + 20) free.delete(place);
    for (let i = offset; i < offset + 20; i++)
      if (!away.has(i) && !places.has(i)) {
        const n = free.values().next().value ?? i % 16;
        places.set(i, n);
        free.delete(n);
      }
  }
}
export const onBench = (i: number, place: number): Actor => ({
  i,
  side: i >= 20 ? 1 : 0,
  slot: i % 20,
  action: "bench",
  x: (i >= 20 ? 19 : -19) + (place - 7.5) * 1.97,
  y: -45.92,
  vx: 0,
  vy: 0,
});
