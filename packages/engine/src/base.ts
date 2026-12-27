import { fnv1a } from "@blipit/sports-core/hash";
import { validate, type Stats } from "@blipit/league";
import { draw } from "./draw";
import { lineUp } from "./brains";
import type { Game, Team, Side, Kind, XY, Coach, Brain, Frame, Box } from "./types";
export const sides = [0, 1] as const;
export const opp = (s: number): Side => (s === 0 ? 1 : 0);
export const side = (i: number): Side => (i >= 20 ? 1 : 0);
export const dir = (g: Game, s: number) => ((g.period + s) % 2 ? 1 : -1);
export const info = (g: Game, i: number) => g.teams[side(i)].players[i % 20];
export const name = (g: Game, i: number) => info(g, i).name.split(" ").at(-1);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b));
export const dist = (a: XY, b: XY) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
export const roll = (g: Game, key: string | number, i = 0) => draw(g.key, [g.tick, key, i]);
export function emit(
  g: Game,
  kind: Kind,
  text: string,
  player = -1,
  other = -1,
  s = player < 0 ? -1 : side(player),
) {
  const { tick, clock, period, puck, score } = g;
  g.events.push({
    tick,
    clock,
    period,
    kind,
    player,
    other,
    side: s,
    text,
    x: puck.x,
    y: puck.y,
    score: [...score],
  });
}
export const emptyStats = (): Stats => ({
  goals: 0,
  assists: 0,
  shots: 0,
  plus: 0,
  pim: 0,
  pp: 0,
  sh: 0,
  toi: 0,
  fo: 0,
  draws: 0,
  blocks: 0,
  hits: 0,
  against: 0,
  saves: 0,
  shutouts: 0,
  shifts: 0,
  takeaways: 0,
});
export const newPuck = () => ({ x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: -1 });
export const initialCoach = (t: Team): Coach => ({
  strategy: "Balanced",
  forecheck: 2,
  breakout: "Carry",
  pressure: 50,
  special: "Umbrella",
  line: -1,
  pair: -1,
  match: false,
  goalie: t.starter,
  pull: false,
  timeout: false,
  order: [...t.units.so],
  risk: 50,
});
export function start(
  away: Team,
  home: Team,
  seed: string,
  options: {
    id?: string;
    periodSeconds?: number;
    /** Passing a stored rules object also restores its original substitution policy. */
    version?: 1;
    reliefTiebreak?: boolean;
    otSeconds?: number;
    playoff?: boolean;
    managed?: number;
  } = {},
): Game {
  for (const t of [away, home]) {
    const errors = validate(t);
    if (errors.length) throw Error(errors[0]);
  }
  const teams: [Team, Team] = structuredClone([away, home]),
    periodSeconds = options.periodSeconds ?? 1200;
  const players = Array.from({ length: 40 }, (_, i): Brain => ({
    i,
    side: side(i),
    slot: i % 20,
    x: 0,
    y: 40,
    vx: 0,
    vy: 0,
    target: { x: 0, y: 0 },
    lastSeen: { x: 0, y: 0 },
    energy: 1,
    confidence: 0.5,
    reaction: Math.max(1, Math.round((110 - teams[side(i)].players[i % 20].awareness) / 17)),
    next: 0,
    shift: 0,
    action: "change",
    memory: "Opening shift",
    intent: "ready",
    trace: "Resting",
    since: 0,
  }));
  const g: Game = {
    id: options.id ?? fnv1a([away.id, home.id, seed].join("/")),
    key: parseInt(fnv1a(seed), 16),
    version: 2,
    seedVersion: 1,
    seed,
    rules: {
      version: 1,
      periodSeconds,
      otSeconds: options.otSeconds ?? 300,
      playoff: !!options.playoff,
      ...(options.version === 1 && options.reliefTiebreak === undefined
        ? {}
        : { reliefTiebreak: options.reliefTiebreak ?? true }),
    },
    teams,
    score: [0, 0],
    periods: [[0, 0]],
    shots: [0, 0],
    stats: players.map(emptyStats),
    goals: [],
    forfeit: -1,
    period: 1,
    clock: periodSeconds,
    tick: 0,
    ejected: [],
    players,
    puck: newPuck(),
    active: [[], []],
    events: [],
    coaches: [initialCoach(away), initialCoach(home)],
    commands: [],
    penalties: [],
    delayed: null,
    phase: "faceoff",
    wait: 10,
    spot: { x: 0, y: 0 },
    line: [0, 0],
    pair: [0, 0],
    changed: [0, 0],
    strength: [5, 5],
    offside: -1,
    last: -1,
    touches: [],
    held: 0,
    flight: "",
    intended: -1,
    icing: -1,
    loose: 0,
    shotBy: -1,
    shotQuality: 0,
    shootout: [0, 0],
    attempts: [0, 0],
    managed: options.managed ?? -1,
    prompt: "",
    asked: -500,
    stoppage: "Opening draw",
    hold: [0, 0],
    penaltyFrom: -1,
    lastPass: 0,
    chances: [0, 0],
    releaseAt: 0,
    autoRisk: 50,
  };
  emit(g, "start", away.name + " at " + home.name);
  return g;
}
function framePlayers(g: Game) {
  // The first simulation tick puts the opening units on the ice. Preview
  // that same draw on a copy so a paused broadcast already has both lines
  // and the bench, without recording shifts, events or elapsed time.
  if (g.tick === 0 && g.phase === "faceoff" && !g.active[0].length && !g.active[1].length) {
    g = structuredClone(g);
    g.tick++;
    lineUp(g);
  }
  return g.active.flat().map((j) => {
    const { x, y, vx, vy, action, i, slot, side } = g.players[j];
    return { x, y, vx, vy, action, i, slot, side };
  });
}
export const frame = (g: Game): Frame => ({
  phase: g.phase,
  wait: g.wait,
  ...(g.saveContact &&
  !(g.phase === "faceoff" && g.wait <= 4) &&
  g.tick - g.saveContact.tick <= 4 &&
  g.tick >= g.saveContact.tick
    ? { saveContact: { ...g.saveContact } }
    : {}),
  ...(g.approach ? { approach: { ...g.approach } } : {}),
  ...(g.phase === "shootout" || g.attempts[0] > 0
    ? { attempts: [...g.attempts], shootout: [...g.shootout] }
    : {}),
  strength: g.strength.slice(),
  shots: g.shots.slice(),
  tick: g.tick,
  period: g.period,
  clock: g.clock,
  score: [...g.score],
  puck: { ...g.puck },
  ejected: g.ejected.slice(),
  fight: g.fight ? { ...g.fight } : undefined,
  signal: g.delayed
    ? "Delayed · " + g.delayed.reason
    : g.phase === "play"
      ? g.offside >= 0
        ? "Delayed offside"
        : g.icing >= 0
          ? "Possible icing"
          : ""
      : g.stoppage,
  penalized: g.penalties.map((p) => p.i),
  ...(g.phase === "faceoff" &&
  !g.approach &&
  g.wait > 4 &&
  g.wait <= 8 &&
  !g.stoppage.startsWith("Goal ·")
    ? {
        infraction: g.penalties.find(
          (p) => p.assessedAt === g.tick - (8 - g.wait) && g.active[p.side].includes(p.i),
        )?.i,
      }
    : {}),
  event: g.events.at(-1)?.tick === g.tick ? g.events.at(-1)!.kind : "",
  players: framePlayers(g),
});
export function box(g: Game): Box {
  if (g.phase !== "final") throw Error("Match still in progress");
  const { id, seed, teams, score, shots, periods, period, shootout, goals, stats, forfeit } = g;
  return structuredClone({
    id,
    seed,
    teams: teams.map((t) => t.id),
    score,
    shots,
    periods,
    period,
    shootout,
    goals,
    stats,
    forfeit,
  });
}
export const eventHash = (g: Game) => fnv1a(JSON.stringify(g.events));
