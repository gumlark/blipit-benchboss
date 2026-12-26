import type { Game, Side, Penalty, Coach, XY } from "./types";
import { opp, side, dir, name, emit, info, sides, roll, newPuck, clamp } from "./base";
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
  g.penalties.push({
    i,
    side: s,
    kind,
    reason,
    remaining: minutes * 60,
    offset: exempt,
    queued: !exempt && count(g, s) >= 2,
  });
  emit(g, "penalty", name(g, i) + " · " + reason + " · " + minutes + " min", i);
  manpower(g, true);
}
function finishPenalty(g: Game, p: Penalty, goal = false) {
  if (goal && p.kind === "Double" && p.remaining > 120) {
    p.remaining = 120;
    emit(g, "release", "First minor ends. Two minutes remain.", p.i);
    return;
  }
  g.penalties.splice(g.penalties.indexOf(p), 1);
  const next = g.penalties.find((q) => q.side === p.side && q.queued);
  if (next && !p.offset) {
    next.queued = false;
    emit(g, "penalty", "Queued penalty starts for " + name(g, next.i), next.i);
  } else if (overtime(g) && !p.offset && !goal) {
    g.hold = [...g.strength];
    g.hold[p.side]++;
  }
  emit(g, "release", name(g, p.i) + " leaves the box", p.i);
  manpower(g, goal);
}
export function runPenalties(g: Game) {
  for (const p of g.penalties.filter((p) => !p.queued && !g.penalties.some(other=> other.i===p.i && other!==p && other.remaining>0 && (p.kind==="Misconduct"&&other.kind!=="Misconduct"||p.offset&&p.kind==="Major"&&!other.offset&&other.kind==="Minor")))) {
    if (p.queued || p.remaining === 0) continue;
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
export function bench(g: Game) {
  for (const s of sides) {
    const c = g.coaches[s],
      behind = g.score[s] < g.score[opp(s)],
      urgent = g.period === 3 && g.clock < 65 + c.risk && behind;
    if (g.managed !== s) {
      if (urgent && !c.pull && g.puck.x * dir(g, s) > 0)
        coach(g, s, { pull: true, strategy: "Attack" }, "auto");
      else if (!behind && c.pull) coach(g, s, { pull: false }, "auto");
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
                  : behind && !c.timeout && g.period >= 3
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
    if(!scored&&!reason.includes(p.reason))reason+=" · "+p.reason;
    if (!scored) spot = { x: -69 * dir(g, p.side), y: g.puck.y > 0 ? 22 : -22 };
  }
  for(const p of g.pendingDiscipline??[])if(p.eject){if(!g.ejected.includes(p.i)){g.ejected.push(p.i);g.stats[p.i].pim+=10;emit(g,"penalty",name(g,p.i)+" · "+p.reason+" · 10 min",p.i)}}else assess(g,p.i,p.kind,p.reason,p.offset);g.pendingDiscipline=undefined;
  g.penalties = g.penalties.filter((p) => p.remaining > 0);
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
  const goalie = penaltyShot ? d*20+g.coaches[d].goalie : g.active[d].find((j) => j % 20 >= 18);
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
  if (overtime(g) && g.coaches[d].pull && g.delayed?.side !== s) g.forfeit = d;
  whistle(g, "Goal · center ice", { x: 0, y: 0 }, true, !released && g.delayed?.side === d);
  if (g.period >= 4) finish(g);
}
export function penaltyShot(g: Game, i: number, so = false) {
  const s = side(i),
    d = opp(s),
    j = d * 20 + g.coaches[d].goalie;
  const goal = roll(g, "breakaway", i) < 0.32 + (info(g, i).shot - info(g, j).reflexes) / 220;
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
export function shootout(g: Game) {
  const s: Side = g.attempts[0] === g.attempts[1] ? 0 : 1,
    order = [...new Set([...g.coaches[s].order, ...Array.from({ length: 18 }, (_, i) => i)])]
      .map((i) => i + s * 20)
      .filter((i) => !g.ejected.includes(i) && !g.penalties.some((p) => p.i === i));
  penaltyShot(g, order[g.attempts[s] % order.length], true);
  g.wait = 15;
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
  if (g.period >= 3 && g.score[0] !== g.score[1]) {
    finish(g);
    return;
  }
  if (overtime(g)) {
    g.phase = "shootout";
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
