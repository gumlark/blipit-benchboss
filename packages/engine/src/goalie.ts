import { clamp, dir, dist, info, opp, roll, side } from "./base";
import type { Brain, Game, Side, XY } from "./types";

/** Test the puck, not the goalie center. Coordinates match the painted
 * trapezoid, eleven feet either side at the line, fourteen at the boards. */
export function playableByKeeper(p: XY, d: number) {
  const x = d * p.x;
  return x <= 0 && (x >= -89 || Math.abs(p.y) <= 11 + (-89 - x) * (3 / 11));
}

const catchingSide = (g: Game, b: Brain) => dir(g, b.side) * (info(g, b.i).hand === "L" ? -1 : 1);

function pressure(g: Game, s: Side, p: XY) {
  let nearest = 120;
  for (const j of g.active[opp(s)])
    if (j % 20 < 18) nearest = Math.min(nearest, dist(g.players[j], p));
  return nearest;
}

/** A read is made only after actually seeing a free puck. Hold the post on
 * a live wrap, a race the forechecker would win, or a pending icing. */
export function retrieval(g: Game, b: Brain, risk: number) {
  const d = dir(g, b.side),
    p = g.puck,
    x = p.x * d;
  if (
    x > -77 ||
    Math.abs(p.y) > 15 ||
    p.owner >= 0 ||
    g.icing >= 0 ||
    g.flight === "shot" ||
    g.flight === "rebound" ||
    g.last < 0 ||
    (side(g.last) === b.side && g.flight === "pass") ||
    b.i === g.last ||
    p.z > 2 ||
    !playableByKeeper(p, d) ||
    b.x * d > -76
  )
    return;
  const a = info(g, b.i);
  const horizon = 0.16 + a.awareness * 0.002;
  const u = clamp(x + p.vx * d * horizon, -98, -75);
  const y = p.y + p.vy * horizon;
  if (!playableByKeeper({ x: u * d, y }, d) || Math.abs(y) > 14 || u > -78) return;
  // Reach the moving puck around the near post, never through the net.
  const gap = dist(b, p);
  const advantage = pressure(g, b.side, p) - gap;
  if (
    gap > 10 + risk * 9 + a.skating * 0.038 ||
    advantage < 2 + a.discipline * 0.05 - risk * 5 ||
    g.active[b.side].some((i) => i % 20 < 18 && dist(g.players[i], p) + 2 < gap)
  )
    return;
  return { x: u, y };
}

/** Route the goalie around the posts both on collection and on recovery.
 * Uses the goalie's own side when they have to retreat past the net. */
export function aroundCage(b: Brain, d: number, x: number, y: number) {
  const u = b.x * d;
  if (u > -88 && x > -88) return { x, y };
  const flank = Math.sign((Math.abs(b.y) > 3.6 ? b.y : y) || 1);
  if (u > -88 && x <= -88 && Math.abs(b.y) < 4.7) return { x: -87, y: flank * 5.9 };
  if (u <= -88 && x > -88) return { x: u < -94 && Math.abs(b.y) < 4.7 ? -95 : -86, y: flank * 5.8 };
  if (u > -94.5 && x <= -88 && y * flank < 4.7) return { x, y: flank * 4.8 };
  return { x, y };
}

/** Secure a reachable low puck with the stick. Never reach through the
 * net or chase an icing. A direct shot remains subject to the save test. */
export function keeperCanTrap(g: Game, b: Brain) {
  const p = g.puck,
    d = dir(g, b.side);
  if (
    b.replacement !== undefined ||
    b.i === g.last ||
    p.z > 1.8 ||
    p.x * d > -76 ||
    g.flight === "shot" ||
    g.icing >= 0 ||
    (g.flight === "rebound" && g.loose < 3) ||
    !playableByKeeper(p, d)
  )
    return false;
  if (p.x * d < -89 && b.x * d > -89 && Math.min(Math.abs(p.y), Math.abs(b.y)) < 3.5) return false;
  if (b.intent !== "collect puck" && (p.x * d < -89 || Math.abs(p.y) > 7)) return false;
  // A dump through the goal mouth is still a shot on goal.
  if (g.flight === "dump" && p.vx * d < 0 && Math.abs(p.y) < 3.2) return false;
  return dist(p, b) <= 2.6 + info(g, b.i).defense * 0.01;
}

export function saveResponse(
  g: Game,
  b: Brain,
  screen: boolean,
  touch: XY & { z: number } = g.puck,
) {
  const a = info(g, b.i),
    p = g.puck,
    d = dir(g, b.side);
  const glove = catchingSide(g, b),
    offset = (touch.y - b.y) * glove;
  // Target in metres at the same scale as the keeper's equipment.
  const scale = (0.3048 * 72) / a.height;
  const x = Math.abs(offset) * scale,
    z = touch.z * scale;
  const surface =
    z < 0.305
      ? x < 0.203 && z < 0.136
        ? "stick"
        : "pad"
      : z > 0.51 && x < 0.142
        ? "chest"
        : offset > 0
          ? "glove"
          : "blocker";
  const clean = clamp(
    0.53 +
      (a.defense - 66) * 0.004 +
      (a.awareness - 66) * 0.0015 +
      (surface === "glove"
        ? 0.17
        : surface === "chest"
          ? 0.16
          : surface === "blocker"
            ? -0.145
            : -0.055) +
      clamp(offset * 0.025, -0.04, 0.04) -
      (screen ? 0.16 : 0) -
      Math.max(0, Math.abs(offset) - 1.5) * 0.07 -
      (1 - b.energy) * 0.23,
    0.12,
    0.9,
  );
  const control = roll(g, 58) < clean && dist(touch, b) < 4.5;
  const coach = g.coaches[b.side];
  const protect =
    coach.strategy === "Protect" ||
    (g.period >= 3 && g.clock < 150 && g.score[b.side] > g.score[opp(b.side)]);
  const urgent = g.period >= 3 && g.clock < 150 && g.score[b.side] < g.score[opp(b.side)];
  const crowded = pressure(g, b.side, b) < 9;
  const freeze =
    control &&
    (crowded ||
      roll(g, 144, b.i) <
        clamp(
          0.44 +
            (a.discipline - 55) * 0.002 +
            (protect ? 0.24 : 0) -
            (urgent ? 0.38 : 0) -
            (coach.strategy === "Attack" ? 0.18 : 0) -
            (a.creativity - 50) * 0.003,
          0.04,
          0.92,
        ));
  b.memory = b.intent;
  b.since = g.tick;
  b.intent = freeze ? "freeze" : control ? "set for outlet" : "steer rebound";
  b.trace =
    b.intent +
    " · " +
    surface +
    " · " +
    (screen ? "screen" : crowded ? "pressure" : urgent ? "late deficit" : "clear sight");
  // A clean catch is set down for a stick pass. Otherwise send the puck
  // out of the middle if the pad angle and rebound control allow.
  const angle = Math.sign(touch.y - b.y || -glove);
  p.x = control ? d * clamp(b.x * d + 1, -88, -82) : touch.x;
  p.y = control ? b.y + clamp(touch.y - b.y, -1.7, 1.7) : touch.y;
  p.z = control ? 0 : touch.z;
  p.vz = control ? 0 : z < 0.305 ? 1 + 5 * roll(g, 715) : (roll(g, 715) - 0.58) * 12;
  p.vx = control ? 0 : d * (10 + roll(g, 56) * 20 + (surface === "blocker" ? 6 : 0));
  p.vy = control ? 0 : angle * (roll(g, 57) * 23 + (a.defense - 48) * 0.18);
  return freeze ? "freeze" : control ? "outlet" : "rebound";
}

type Clearance = (a: XY, b: XY, foes: Brain[]) => number;
/** Avoid a diagonal through the goal frame. A rim must stay on the
 * goalie's side of the net until it has cleared the post. */
function clearOfNet(p: XY, target: XY, d: number) {
  const start = p.x * d,
    end = target.x * d;
  if (start >= -89) return end >= -89;
  if (end <= start) return false;
  const y = p.y + (target.y - p.y) * ((-89 - start) / (end - start));
  return Math.abs(y) > 4.4 && Math.sign(y) === Math.sign(p.y);
}

export function outlet(g: Game, b: Brain, lane: Clearance) {
  const s = b.side,
    d = dir(g, s),
    p = g.puck,
    a = info(g, b.i);
  const c = g.coaches[s],
    close = pressure(g, s, p) < 9;
  const stretch =
    c.breakout === "Stretch" || (g.period >= 3 && g.clock < 120 && g.score[s] < g.score[opp(s)]);
  const wait = close ? 1 : 2 + Number(a.awareness < 60);
  if (g.held < wait) return;
  const foes = g.active[opp(s)].filter((i) => i % 20 < 18).map((i) => g.players[i]);
  let best = -Infinity,
    receiver = -1;
  const reach = stretch ? 78 : 42 + a.creativity * 0.16;
  const stick = -catchingSide(g, b);
  for (const j of g.active[s]) {
    const q = g.players[j];
    if (q.slot >= 18 || q.replacement !== undefined) continue;
    const gap = dist(p, q);
    if (gap < 7 || gap > reach || !clearOfNet(p, q, d)) continue;
    const opening = lane(p, q, foes),
      forward = (q.x - p.x) * d;
    const reward =
      opening +
      forward * (stretch ? 0.3 : 0.03) -
      gap * 0.13 +
      (Math.sign(q.y - p.y) === stick ? 2 : 0) +
      (q.slot >= 12 && !stretch ? 3 : 0) +
      roll(g, 145, j) * a.creativity * 0.055;
    if (opening < 1.8 + a.discipline * 0.026 || reward <= best) continue;
    best = reward;
    receiver = j;
  }
  const bank = receiver < 0 || (c.breakout === "Chip" && (close || best < 12));
  if (!bank) {
    const q = g.players[receiver];
    const speed = 50 + a.passing * 0.23;
    const time = dist(p, q) / speed;
    const scatter = (100 - a.passing) * (close ? 0.245 : 0.16);
    const aim = {
      x: q.x + q.vx * time,
      y: q.y + q.vy * time + (roll(g, 146, b.i) - 0.5) * scatter,
    };
    if (clearOfNet(p, aim, d)) {
      b.intent = stretch ? "stretch outlet" : "short outlet";
      b.trace = b.intent + " · " + (close ? "pressure" : "open lane") + " · " + c.breakout;
      return { ...aim, receiver, speed };
    }
  }
  const flank = Math.sign(p.y || stick);
  b.intent = "rim the puck";
  b.trace =
    b.intent +
    " · " +
    (close ? "pressure" : c.breakout === "Chip" ? "chip call" : "no safe outlet");
  return {
    x: p.x * d < -89 && Math.abs(p.y) < 5 ? -98 * d : -48 * d,
    y: flank * 42,
    receiver: -1,
    speed: 49 + a.passing * 0.18,
  };
}
