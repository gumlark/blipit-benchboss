import type { Game, Side, Penalty, Coach, XY, Command } from "./types";
import { opp, side, dir, name, emit, sides, newPuck, clamp } from "./base";
import { converts, keeper, nextShooter, openApproach, resolved, skateApproach } from "./breakaway";
export const overtime = (g: Game) => g.period > 3 && !g.rules.playoff;
export const count = (g: Game, s: number) =>
  g.penalties.filter((p) => p.side === s && !p.offset && !p.queued && p.remaining > 0).length;
export function manpower(g: Game, whistle = false) {
  const n = [count(g, 0), count(g, 1)];
  if (whistle) g.hold = [0, 0];
  for (const s of sides)
    g.strength[s] = overtime(g)
      ? Math.min(5, Math.max(g.hold[s], 3 + Math.max(0, n[opp(s)] - n[s])))
      : 5 - n[s];
}
export function assess(g: Game, i: number, kind: Penalty["kind"], reason: string, offset = false) {
  const s = side(i),
    minutes = { Minor: 2, Double: 4, Major: 5, Misconduct: 10 }[kind];
  g.stats[i].pim += minutes;
  const exempt = offset || kind === "Misconduct";
  let queued = !exempt && count(g, s) >= 2;
  // With one clock already running, the minor takes the available clock if
  // a different skater's major was signalled at the same stoppage (26.3).
  if (queued && kind === "Minor") {
    const live = g.penalties.filter(
      (q) => q.side === s && !q.offset && !q.queued && q.remaining > 0,
    );
    const simultaneous = live.find(
      (q) => q.kind === "Major" && q.i !== i && q.assessedAt === g.tick,
    );
    if (simultaneous && live.some((q) => q.assessedAt !== g.tick)) {
      simultaneous.queued = true;
      queued = false;
    }
  }
  g.penalties.push({
    i,
    side: s,
    kind,
    reason,
    remaining: minutes * 60,
    offset: exempt,
    queued,
    assessedAt: g.tick,
  });
  emit(g, "penalty", name(g, i) + " · " + reason + " · " + minutes + " min", i);
  manpower(g, true);
}
function nextClock(g: Game, s: Side) {
  const oldest = g.penalties.find((p) => p.side === s && p.queued);
  if (oldest?.kind !== "Major" || oldest.assessedAt === undefined) return oldest;
  return (
    g.penalties.find(
      (p) =>
        p.queued &&
        p.side === s &&
        p.i !== oldest.i &&
        p.kind === "Minor" &&
        p.assessedAt === oldest.assessedAt,
    ) ?? oldest
  );
}
function finishPenalty(g: Game, p: Penalty, goal = false) {
  if (goal && p.kind === "Double" && p.remaining > 120) {
    p.remaining = 120;
    emit(g, "release", "First minor ends. Two minutes remain.", p.i);
    return;
  }
  g.penalties.splice(g.penalties.indexOf(p), 1);
  const next = nextClock(g, p.side);
  if (next && !p.offset) {
    next.queued = false;
    emit(g, "penalty", "Queued penalty starts for " + name(g, next.i), next.i);
  } else if (overtime(g) && !p.offset && !goal) {
    g.hold = [...g.strength];
    g.hold[p.side]++;
  }
  manpower(g, goal);
  const eligible = !g.ejected.includes(p.i) && !g.penalties.some((q) => q.i === p.i);
  // The penalty clock and the gate are separate. A queued player replaces
  // the expiring clock, leaving no opening. Append to preserve expiry order,
  // including through serialization. Matching majors and misconducts already
  // have their own wait-for-whistle rule and never enter this FIFO.
  if (goal) {
    if (eligible) emit(g, "release", name(g, p.i) + " leaves the box", p.i);
    return;
  }
  if (eligible)
    g.penalties.push({ ...p, remaining: 0, queued: false, offset: true, waiting: true });
  if (next) return;
  const index = g.penalties.findIndex((q) => q.waiting && q.side === p.side);
  if (index < 0) return;
  const [out] = g.penalties.splice(index, 1);
  emit(g, "release", name(g, out.i) + " leaves the box", out.i);
}
function releaseAtStoppage(g: Game) {
  for (const p of g.penalties) {
    if (p.waiting) emit(g, "release", name(g, p.i) + " cleared at the stoppage", p.i);
  }
  g.penalties = g.penalties.filter((p) => p.remaining > 0);
}
function running(g: Game, p: Penalty) {
  if (p.queued || p.remaining <= 0) return false;
  if (p.kind === "Misconduct")
    return !g.penalties.some((q) => q.i === p.i && q.remaining > 0 && q.kind !== "Misconduct");
  if (p.offset && p.kind === "Major")
    return !g.penalties.some(
      (q) => q.i === p.i && q.remaining > 0 && !q.offset && q.kind === "Minor",
    );
  return true;
}
export function runPenalties(g: Game) {
  // Snapshot before touching the first clock. A newly opened timer starts next tick.
  for (const p of g.penalties.filter((p) => running(g, p))) {
    p.remaining = Math.max(0, (Math.round(p.remaining * 5) - 1) / 5);
    if (p.remaining === 0 && !p.offset) finishPenalty(g, p);
  }
}
export function powerGoal(g: Game, s: Side) {
  const target = opp(s);
  if (g.strength[s] <= g.strength[target]) return false;
  const p = g.penalties
    .filter(
      (v) => v.side === target && !v.queued && !v.offset && ["Minor", "Double"].includes(v.kind),
    )
    .sort(
      (a, b) =>
        (a.remaining > 120 ? a.remaining - 120 : a.remaining) -
        (b.remaining > 120 ? b.remaining - 120 : b.remaining),
    )[0];
  if (!p) return false;
  finishPenalty(g, p, true);
  return true;
}
export function coach(g: Game, s: Side, patch: Partial<Coach>, source: "human" | "auto" = "human") {
  const c = g.coaches[s],
    v = { ...c, ...patch };
  if (
    g.phase === "final" ||
    (v.goalie !== c.goalie &&
      !!g.approach &&
      (g.approach.kind === "shootout" || !resolved(g.approach))) ||
    Object.keys(patch).some((k) => !(k in c)) ||
    ![18, 19].includes(v.goalie) ||
    ![-1, 0, 1, 2, 3].includes(v.line) ||
    ![-1, 0, 1, 2].includes(v.pair) ||
    ![1, 2, 3].includes(v.forecheck) ||
    !["Carry", "Chip", "Stretch"].includes(v.breakout) ||
    !["Balanced", "Attack", "Protect"].includes(v.strategy) ||
    !["Umbrella", "Crash"].includes(v.special) ||
    ![v.pull, v.match, v.timeout].every((x) => typeof x === "boolean") ||
    ![v.risk, v.pressure].every((x) => Number.isFinite(x) && x >= 0 && x <= 100) ||
    !Array.isArray(v.order) ||
    new Set(v.order).size !== v.order.length ||
    v.order.length < 3 ||
    v.order.some((i) => !Number.isInteger(i) || i < 0 || i >= 18)
  )
    return false;
  if (
    patch.timeout !== undefined &&
    (c.timeout || !patch.timeout || g.phase === "play" || g.icing === s)
  )
    return false;
  if (overtime(g) && c.pull && !v.pull && g.phase === "play") return false;
  if (patch.timeout)
    for (const b of g.players) if (b.side === s) b.energy = clamp(b.energy + 0.45, 0, 1);
  g.commands.push({ tick: g.tick, side: s, patch: structuredClone(patch), source });
  g.coaches[s] = v;
  if (g.managed === s) g.prompt = "";
  emit(
    g,
    "coach",
    g.teams[s].abbr +
      " · " +
      Object.entries(patch)
        .map(
          ([k, x]) =>
            k +
            " " +
            (k === "goalie"
              ? name(g, s * 20 + Number(x))
              : k === "line" || k === "pair"
                ? x === -1
                  ? "auto"
                  : Number(x) + 1
                : x),
        )
        .join(", "),
    -1,
    -1,
    s,
  );
  return true;
}
export function setManager(g: Game, managed: number) {
  if (g.phase === "final" || ![-1, 0, 1].includes(managed) || g.managed === managed) return false;
  const side: Side = (managed === -1 ? g.managed : managed) as Side;
  g.managed = managed;
  g.prompt = "";
  g.asked = -500;
  g.commands.push({ tick: g.tick, managed, side, patch: {}, source: "human" });
  emit(
    g,
    "coach",
    managed === -1 ? "Both benches on auto" : "Managing " + g.teams[side].name,
    -1,
    -1,
    side,
  );
  return true;
}
export function applyInput(g: Game, input: Command) {
  if (input.tick !== g.tick || input.source !== "human" || ![0, 1].includes(input.side))
    return false;
  return input.managed !== undefined
    ? setManager(g, input.managed)
    : coach(g, input.side, input.patch);
}
export function bench(g: Game) {
  for (const s of sides) {
    const c = g.coaches[s],
      deficit = g.score[opp(s)] - g.score[s],
      behind = deficit > 0,
      urgent = g.period === 3 && g.clock < 65 + c.risk && behind && deficit <= 2;
    if (g.managed !== s) {
      if (
        urgent &&
        g.phase === "play" &&
        !c.pull &&
        g.puck.owner >= 0 &&
        side(g.puck.owner) === s &&
        g.puck.x * dir(g, s) > 0
      )
        coach(g, s, { pull: true, strategy: "Attack" }, "auto");
      else if ((!urgent || g.phase !== "play") && c.pull && !overtime(g))
        coach(g, s, { pull: false }, "auto");
      if (g.period === 3 && g.clock < 300 && c.strategy === "Balanced" && g.score[0] !== g.score[1])
        coach(g, s, { strategy: behind ? "Attack" : "Protect" }, "auto");
      if (
        g.stats[s * 20 + c.goalie].against - g.stats[s * 20 + c.goalie].saves >= 5 &&
        c.goalie === g.teams[s].starter &&
        g.phase !== "play"
      )
        coach(g, s, { goalie: c.goalie === 18 ? 19 : 18 }, "auto");
    } else if (!g.prompt && g.tick - g.asked > 400) {
      g.prompt =
        urgent && !c.pull
          ? "Extra attacker"
          : g.phase === "shootout"
            ? "Shootout order"
            : g.phase !== "play"
              ? g.strength[s] < g.strength[opp(s)]
                ? "Penalty kill"
                : g.strength[s] > g.strength[opp(s)]
                  ? "Power play"
                  : behind &&
                      !c.timeout &&
                      g.period >= 3 &&
                      g.phase === "faceoff" &&
                      g.icing !== s &&
                      g.active[s].some((i) => g.players[i].slot < 18 && g.players[i].energy < 0.8)
                    ? "Timeout"
                    : g.clock > g.rules.periodSeconds - 5
                      ? "Opening strategy"
                      : "Match lines"
              : "";
      if (g.prompt) g.asked = g.tick;
    }
  }
}
export function whistle(g: Game, reason: string, spot: XY, scored = false, washed = false) {
  if (g.delayed) {
    const p = g.delayed;
    g.delayed = null;
    if (!washed || p.kind === "Major" || p.kind === "Misconduct" || p.kind === "Double")
      assess(g, p.i, washed && p.kind === "Double" ? "Minor" : p.kind, p.reason);
    if (!scored && !reason.includes(p.reason)) reason += " · " + p.reason;
    if (!scored) spot = { x: -69 * dir(g, p.side), y: g.puck.y > 0 ? 22 : -22 };
  }
  for (const p of g.pendingDiscipline ?? [])
    if (p.eject) {
      if (!g.ejected.includes(p.i)) {
        g.ejected.push(p.i);
        g.stats[p.i].pim += 10;
        emit(g, "penalty", name(g, p.i) + " · " + p.reason + " · 10 min", p.i);
      }
    } else assess(g, p.i, p.kind, p.reason, p.offset);
  g.pendingDiscipline = undefined;
  releaseAtStoppage(g);
  manpower(g, true);
  g.phase = "faceoff";
  g.wait = scored ? 20 : 8;
  g.spot = spot;
  g.stoppage = reason;
  g.puck.owner = -1;
  g.offside = -1;
  g.icing = -1;
  g.flight = "";
  g.touches = [];
  g.held = 0;
  if (!scored) emit(g, "whistle", reason);
  bench(g);
}
export function finish(g: Game) {
  if (g.phase === "final") return;
  g.phase = "final";
  g.prompt = "";
  const w: Side = g.score[0] > g.score[1] ? 0 : 1;
  for (const s of sides) {
    const played = g.stats.slice(s * 20 + 18, s * 20 + 20).filter((p) => p.toi > 0);
    if (played.length === 1 && !g.goals.some((q) => side(q.player) !== s)) played[0].shutouts = 1;
  }
  emit(g, "final", g.teams[w].name + " win " + g.score[w] + "–" + g.score[opp(w)], -1, -1, w);
}
export function score(g: Game, i: number, penaltyShot = false) {
  const s = side(i),
    d = opp(s),
    pp = !penaltyShot && g.strength[s] > g.strength[d],
    sh = !penaltyShot && g.strength[s] < g.strength[d];
  const helpers = penaltyShot
    ? []
    : [...new Set(g.touches.filter((j) => j !== i && side(j) === s))].slice(0, 2);
  const goalie = penaltyShot
    ? (g.approach?.goalie ?? keeper(g, i))
    : g.active[d].find((j) => j % 20 >= 18);
  const type = penaltyShot ? "PS" : goalie === undefined ? "EN" : pp ? "PP" : sh ? "SH" : "EV";
  g.score[s]++;
  g.periods[g.period - 1][s]++;
  g.stats[i].goals++;
  if (pp) g.stats[i].pp++;
  if (sh) g.stats[i].sh++;
  for (const j of helpers) g.stats[j].assists++;
  if (!pp && !penaltyShot)
    for (const t of sides)
      for (const j of g.active[t]) if (j % 20 < 18) g.stats[j].plus += s === t ? 1 : -1;
  g.goals.push({ player: i, helpers, type, period: g.period, clock: g.clock });
  emit(
    g,
    "goal",
    "GOAL · " +
      name(g, i) +
      " (" +
      type +
      ")" +
      (helpers.length ? " · " + helpers.map((j) => name(g, j)).join(", ") : ""),
    i,
    goalie ?? -1,
  );
  g.players[i].confidence = Math.min(1, g.players[i].confidence + 0.14);
  const released = !penaltyShot && powerGoal(g, s);
  if (overtime(g) && goalie === undefined && g.delayed?.side !== s) g.forfeit = d;
  whistle(g, "Goal · center ice", { x: 0, y: 0 }, true, !released && g.delayed?.side === d);
  if (g.period >= 4) finish(g);
}
/** Immediate, single-attempt adjudication for callers outside the live stepper. */
export function penaltyShot(g: Game, i: number, so = false) {
  const j = keeper(g, i);
  recordAttempt(g, i, j, so, converts(g, i, j, g.tick));
}
function recordAttempt(g: Game, i: number, j: number, so: boolean, goal: boolean) {
  const s = side(i);
  emit(
    g,
    so ? "shootout" : "penaltyShot",
    name(g, i) + (goal ? " scores!" : " denied by " + name(g, j)),
    i,
    j,
  );
  if (so) {
    g.attempts[s]++;
    if (goal) g.shootout[s]++;
  } else {
    g.stats[i].shots++;
    g.shots[s]++;
    g.stats[j].against++;
    if (goal) score(g, i, true);
    else {
      g.stats[j].saves++;
      whistle(g, "Penalty shot saved", { x: 69 * dir(g, s), y: 22 });
    }
  }
}
export function startPenaltyShot(g: Game, shooter: number) {
  openApproach(g, "penaltyShot", shooter);
}
export function advanceApproach(g: Game) {
  const a = g.approach!;
  if (!skateApproach(g, a)) return;
  const so = a.kind === "shootout";
  recordAttempt(g, a.shooter, a.goalie, so, a.stage === "goal");
  if (so) {
    g.stoppage =
      a.stage === "goal" ? "Shootout goal · " + name(g, a.shooter) : "Save · " + name(g, a.goalie);
    g.wait = 8;
    decideShootout(g);
  }
}
export function shootout(g: Game, watched = false) {
  const next = nextShooter(g);
  if (next.unavailable !== undefined) {
    const winner = opp(next.unavailable);
    emit(
      g,
      "shootout",
      g.teams[next.unavailable].abbr + " · No eligible shooter",
      -1,
      -1,
      next.unavailable,
    );
    g.shootout[winner]++;
    g.score[winner]++;
    finish(g);
    return;
  }
  if (watched) return openApproach(g, "shootout", next.shooter);
  penaltyShot(g, next.shooter, true);
  g.wait = 15;
  decideShootout(g);
}
function decideShootout(g: Game) {
  for (const t of sides)
    if (
      g.shootout[t] > g.shootout[opp(t)] + Math.max(0, 3 - g.attempts[opp(t)]) &&
      (g.attempts[t] <= 3 || g.attempts[0] === g.attempts[1])
    ) {
      g.score[t]++;
      finish(g);
      return;
    }
}
export function horn(g: Game) {
  if (g.phase === "final") return;
  if (g.delayed) whistle(g, "Penalty at the horn", { x: 0, y: 0 });
  else releaseAtStoppage(g);
  if (g.period >= 3 && g.score[0] !== g.score[1]) {
    finish(g);
    return;
  }
  if (overtime(g)) {
    g.phase = "shootout";
    g.stoppage = "Shootout";
    g.puck = newPuck();
    g.active = [[], []];
    g.wait = 12;
    g.asked = -500;
    bench(g);
    emit(g, "shootout", "Shootout · three rounds then sudden death");
    return;
  }
  emit(g, "intermission", "End of period " + g.period);
  g.phase = "intermission";
  g.wait = 35;
  g.prompt = "";
  g.stoppage = "Intermission";
  g.puck = newPuck();
}
export function restart(g: Game) {
  g.period++;
  g.periods.push([0, 0]);
  g.clock = overtime(g) ? g.rules.otSeconds : g.rules.periodSeconds;
  g.active = [[], []];
  g.changed = [g.tick, g.tick];
  g.asked = -500;
  for (const s of sides) if (g.coaches[s].pull) coach(g, s, { pull: false }, "auto");
  for (const b of g.players) {
    b.energy = 1;
    b.shift = 0;
  }
  whistle(g, "Start of period " + g.period, { x: 0, y: 0 });
  if (g.period >= 4) emit(g, "overtime", "Sudden death · change ends");
}
