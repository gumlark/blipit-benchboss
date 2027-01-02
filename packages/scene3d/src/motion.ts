import type { Actor, Frame } from "@blipit/engine";
import { limit } from "./skate";
export const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const end = (a: Actor, f: Frame) =>
  (a.side + (f.approach?.kind === "shootout" ? 1 : f.period)) % 2 ? 1 : -1;
export const strideState = (i: number) => ({
  yaw: 0,
  support: { loose: 0, reach: 0, lane: 0, control: 0 },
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
  // A cut must not depend on the frame we sought from.
  if (snap) Object.assign(m, strideState(a.i));
  const p = f.puck,
    dx = p.x - a.x,
    dz = p.y - a.y,
    range = Math.hypot(dx, dz);
  const bearing = Math.atan2(dx, dz),
    travel = Math.atan2(a.vx, a.vy),
    speed = Math.hypot(a.vx, a.vy);
  const goalie = a.slot >= 18 && a.i < 40,
    official = a.i >= 40;
  // sample() interpolates the last carry into a frame that already has
  // no owner. Keep the releasing skater facing the stick until lift-off.
  const releasing =
    !goalie &&
    !official &&
    p.owner === -1 &&
    p.z === 0 &&
    range < 3 &&
    (a.action === "shoot" || a.action === "pass");
  const bench = a.action === "bench",
    possession = p.owner === a.i || releasing,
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
  const change = snap ? 0 : angle(face - m.yaw);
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
  if (!goalie && !official && !bench) {
    // "glide" also marks tiny steering corrections. Reserve the two-foot
    // coast for a real deceleration or a committed carve. A skater holding
    // speed still has to alternate pushes and recover the unloaded foot.
    const speedWeight = limit((speed - 0.8) / 4.5, 0, 1);
    const braking = limit((-acceleration - 3) / 15, 0, 1);
    const hardEdge = limit((Math.abs(m.edge) - 0.44) * 2, 0, 1);
    const drive =
      speedWeight *
      (0.8 + 0.08 * Math.sin(m.gait * 0.37) + 0.12 * limit(acceleration / 15, 0, 1)) *
      (1 - 0.85 * Math.max(braking, hardEdge));
    const beforeDrive = m.drive;
    m.drive = adapt(m.drive, drive, braking > 0.5 ? 7 : 10);
    if (!snap) {
      // Advance through a full left/right cycle per 2π. Quick opening
      // steps lengthen as the player reaches cruising speed.
      const average = (m.speed + speed) * 0.5;
      const cadence =
        limit(average / 5, 0, 1) *
        (5.65 +
          Math.min(average, 26) * 0.16 +
          2.55 * limit(acceleration / 14, 0, 1) * limit(1 - average / 25, 0, 1));
      // Use the mean thrust over this interval, including the start of
      // a push when rendering one sample per simulation tick.
      m.gait += seconds * cadence * (0.5 + 0.31 * (beforeDrive + m.drive));
    }
  } else {
    const drive =
      a.action === "glide" || acceleration < -5
        ? 0.09
        : speed < 1
          ? 0.04
          : limit(0.62 + acceleration * 0.046 + 0.17 * Math.sin(m.gait * 0.37), 0.28, 1);
    m.drive = adapt(m.drive, drive, 7);
    if (!bench && !snap) m.gait += seconds * (m.speed + speed) * 0.228 * (0.43 + 0.57 * m.drive);
  }
  // A retreating defender probes the passing lane. A forward on a break
  // pumps the guide arm, then gets it back onto the shaft as the puck nears.
  const available =
    !possession &&
    !bench &&
    !goalie &&
    !official &&
    a.action !== "faceoff" &&
    a.action !== "shoot" &&
    a.action !== "pass";
  const cover = available && defending && p.owner >= 0 && (a.slot >= 12 || range < 13);
  const reach = cover ? limit((23 - range) / 11, 0, 1) * limit((range - 3) / 4, 0, 1) : 0;
  const sprint =
    available && !backwards ? limit((speed - 11) / 5, 0, 1) * limit((range - 6) / 8, 0, 1) : 0;
  const loose = Math.max(reach, sprint) > (m.support.loose > 0.5 ? 0.36 : 0.65);
  // sample() reports the next owner even at the start of an incoming pass.
  // Close the guide over the last few feet of visible travel, independently
  // of playback speed. A normal carry is about two feet from the skates.
  const ahead = range * Math.cos(bearing - m.yaw);
  // A cross-ice pass can also arrive from behind. Give the receiver a
  // fraction of a stride to cushion the pass out in front of the skates.
  const near = limit((5.5 - range) / 2.5, 0, 1) * limit((ahead - 0.25) / 0.65, 0, 1);
  const arrival = near * near * (3 - 2 * near);
  // Only a new reception needs the approach. A carrier can turn over
  // the puck without letting go, even when it crosses behind a skate.
  let control = 0;
  if (p.owner === a.i) {
    if (m.support.control === 1 || (snap && range < 3)) control = 1;
    else control = snap ? arrival : Math.min(arrival, m.support.control + seconds * 6.25);
  }
  m.support = {
    control,
    loose: adapt(m.support.loose, Number(loose), loose ? 8 : 14),
    reach: adapt(m.support.reach, reach, 9),
    lane: adapt(m.support.lane, Math.sin(bearing - m.yaw), 8),
  };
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
