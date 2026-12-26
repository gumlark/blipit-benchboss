import { dir, info, name, newPuck, opp, side, sides } from "./base";
import { draw } from "./draw";
import type { Approach, Brain, Game } from "./types";

// Stopped time at 5 Hz. Do not put the result, or an outcome-dependent target,
// into a replay frame, a saved match, or the event stream before the finish.
const SETUP = 4;
const RELEASE = SETUP + 19;
const RESULT = RELEASE + 2;
export const approachResultTick = (a: Approach) => a.started + RESULT;
const stageAt = (elapsed: number) =>
  elapsed < SETUP ? "setup" : elapsed < RELEASE ? "skate" : "release";
export const resolved = (a: Approach) => a.stage === "goal" || a.stage === "save";

export function nextShooter(g: Game) {
  const s = g.attempts[0] === g.attempts[1] ? 0 : 1;
  const orders = sides.map((t) =>
    [...new Set([...g.coaches[t].order, ...Array.from({ length: 18 }, (_, i) => i)])]
      .map((i) => i + t * 20)
      .filter(
        (i) =>
          !g.ejected.includes(i) &&
          !g.penalties.some((p) => p.i === i && p.kind === "Misconduct" && p.remaining > 0),
      ),
  );
  // Rule 84.4. Both clubs can start fresh once the shorter list runs out.
  // Consult the actual log so that a mid-shootout coach edit cannot repeat a shooter.
  const cycle = Math.min(orders[0].length, orders[1].length);
  if (cycle === 0) return { unavailable: orders[0].length ? (1 as const) : (0 as const) };
  let remaining = g.attempts[s] % cycle;
  const used = new Set<number>();
  for (let k = g.events.length - 1; k >= 0 && remaining > 0; k--) {
    const e = g.events[k];
    if (e.kind === "shootout" && e.side === s && e.player >= 0) {
      used.add(e.player);
      remaining--;
    }
  }
  return { shooter: orders[s].find((i) => !used.has(i))! };
}

export const keeper = (g: Game, shooter: number) => {
  const d = opp(side(shooter));
  return d * 20 + g.coaches[d].goalie;
};

// The same chance and draw key for immediate adjudication and watched attempts.
export const converts = (g: Game, i: number, j: number, tick: number) =>
  draw(g.key, [tick, "breakaway", i]) < 0.32 + (info(g, i).shot - info(g, j).reflexes) / 220;

export function openApproach(g: Game, kind: Approach["kind"], shooter: number) {
  const s = side(shooter),
    goalie = keeper(g, shooter),
    so = kind === "shootout";
  const round = so ? g.attempts[s] + 1 : 1;
  if (!so) g.priorUnits = g.active;
  g.approach = { kind, shooter, goalie, round, started: g.tick, stage: "setup" };
  g.phase = so ? "shootout" : "faceoff";
  g.active = s === 0 ? [[shooter], [goalie]] : [[goalie], [shooter]];
  g.wait = RESULT;
  g.spot = { x: 0, y: 0 };
  g.puck = newPuck();
  g.icing = g.offside = g.shotBy = g.intended = -1;
  g.flight = "";
  g.held = 0;
  g.touches = [];
  g.stoppage =
    (so ? (round > 3 ? "Sudden death" : "Shootout") + " · Round " + round : "Penalty shot") +
    " · " +
    name(g, shooter) +
    " vs " +
    name(g, goalie);
  pose(g, g.approach, 0);
}

export function closeApproach(g: Game) {
  if (g.priorUnits) g.active = g.priorUnits;
  g.priorUnits = undefined;
  g.approach = undefined;
}

function place(actor: Brain, x: number, y: number, action: string, still: boolean) {
  actor.vx = still ? 0 : (x - actor.x) * 5;
  actor.vy = still ? 0 : (y - actor.y) * 5;
  actor.x = x;
  actor.y = y;
  actor.action = action;
}

// Rule 24.2. Pick up the stationary puck at center, accelerate, cut across
// the keeper and shoot once. The hand and route set the visible stick side.
// Direction in the shootout follows periods one and three (84.4), not OT.
function pose(g: Game, a: Approach, elapsed: number) {
  const shooter = g.players[a.shooter],
    keeper = g.players[a.goalie],
    player = info(g, a.shooter);
  const d = a.kind === "shootout" ? (shooter.side ? -1 : 1) : dir(g, shooter.side);
  const hand = (player.hand === "L" ? -1 : 1) * d;
  const variation = draw(g.key, [a.started, "approach", a.shooter]);
  const lane = (variation < 0.5 ? -1 : 1) * hand;
  const arch = lane * (4 + (6 * player.creativity) / 100);
  const elapsedSkate = Math.min(RELEASE - SETUP, Math.max(0, elapsed - SETUP));
  const u = elapsedSkate / (RELEASE - SETUP);
  const flight = Math.max(0, elapsed - RELEASE);
  const fraction = u * (0.55 + u * 0.45);
  const x = 68 * fraction;
  const y = Math.sin(Math.PI * fraction) * arch + lane * 1.6 * Math.sin(2 * Math.PI * fraction);
  const reach = hand * (1.05 + 0.43 * Math.sin(u * Math.PI * 5));
  const setup = elapsed < SETUP;
  const done = resolved(a);
  const action = done ? "glide" : u < 1 ? (setup ? "glide" : "skate") : "shoot";
  place(shooter, d * (x - 1.55 + flight * 3.1), y - reach + lane * flight, action, setup || done);
  // Hold the line until the puck is touched, then come out, track and retreat.
  const depth = 89 - 6 * Math.min(1, u * 2.5) + 3 * Math.max(0, (u - 0.65) / 0.35) + flight * 0.4;
  const aim = -lane * (1.45 + variation);
  const targetY = y * 0.19 + lane * 0.9 * u;
  const shift = done && a.stage === "save" ? aim * 0.74 : targetY + (aim - targetY) * flight * 0.2;
  place(keeper, d * depth, shift, flight ? "save" : "track", setup || done);
  const puck = g.puck;
  const px = flight === 2 ? (a.stage === "goal" ? 90.55 : depth - 0.72) : x + flight * 10.25;
  const py = y + (aim * flight) / 2;
  const z = flight * (0.5 + 0.85 * variation);
  puck.vx = done ? 0 : (d * px - puck.x) * 5;
  puck.vy = done ? 0 : (py - puck.y) * 5;
  puck.vz = done ? 0 : (z - puck.z) * 5;
  puck.x = px ? d * px : 0;
  puck.y = py;
  puck.z = z;
  puck.owner = setup || u === 1 ? -1 : a.shooter;
}

export function skateApproach(g: Game, a: Approach) {
  const elapsed = g.tick - a.started;
  g.wait = RESULT - elapsed;
  a.stage =
    elapsed < RESULT
      ? stageAt(elapsed)
      : converts(g, a.shooter, a.goalie, a.started)
        ? "goal"
        : "save";
  pose(g, a, elapsed);
  return resolved(a);
}

/** Validate untrusted persisted attempts before stepping the saved game. */
export function validApproach(g: Game) {
  const a = g.approach;
  if (a === undefined) return g.priorUnits === undefined;
  if (
    !a ||
    !["shootout", "penaltyShot"].includes(a.kind) ||
    !Number.isSafeInteger(a.started) ||
    a.started < 0 ||
    a.started > g.tick ||
    ![a.shooter, a.goalie].every((i) => Number.isInteger(i) && i >= 0 && i < 40) ||
    a.shooter % 20 >= 18 ||
    a.goalie % 20 < 18 ||
    side(a.goalie) === side(a.shooter) ||
    !Number.isSafeInteger(a.round) ||
    a.round < 1 ||
    ![a.shooter, a.goalie].every(
      (i) => g.active[side(i)].length === 1 && g.active[side(i)][0] === i,
    )
  )
    return false;
  const done = resolved(a),
    so = a.kind === "shootout",
    elapsed = g.tick - a.started;
  if (g.phase !== (so ? "shootout" : "faceoff") && !(done && g.phase === "final")) return false;
  if (done) {
    const hold = !so && a.stage === "goal" ? 20 : 8;
    if (elapsed < RESULT || g.wait !== hold - (elapsed - RESULT) || g.wait < (so ? 1 : 5))
      return false;
  } else if (elapsed >= RESULT || a.stage !== stageAt(elapsed) || g.wait !== RESULT - elapsed)
    return false;
  if (g.puck.owner !== (a.stage === "skate" ? a.shooter : -1)) return false;
  if (so)
    return (
      g.priorUnits === undefined &&
      !g.rules.playoff &&
      a.round === g.attempts[side(a.shooter)] + Number(!done) &&
      g.attempts[opp(side(a.shooter))] === a.round - Number(side(a.shooter) === 0)
    );
  return (
    a.round === 1 &&
    Array.isArray(g.priorUnits) &&
    g.priorUnits.length === 2 &&
    g.priorUnits.every(
      (line, s) =>
        Array.isArray(line) &&
        new Set(line).size === line.length &&
        line.every((i) => Number.isInteger(i) && i >= 0 && i < 40 && side(i) === s),
    )
  );
}
