/** Extra seed diagnostics. Run yarn tsx scripts/qa.ts 8 1200, optionally add reverse. */
import { makeLeague } from "@blipit/league";
import { step, start, sides, side, eventHash } from "@blipit/engine";
const [a, b] = makeLeague("audit");
const reports: Record<string, { count: number; first: unknown }> = {};
const games = Number(process.argv[2] ?? 8),
  seconds = Number(process.argv[3] ?? 1200);
const reverse = process.argv[4] === "reverse";
const wins = [0, 0],
  goals = [0, 0],
  shots = [0, 0];
let fights = 0,
  ejections = 0,
  hits = 0,
  penalties = 0,
  bench = 0,
  overtime = 0,
  shootout = 0,
  ticks = 0,
  events = 0;
for (let i = 0; i < games; i++) {
  const g = start(reverse ? b : a, reverse ? a : b, "audit-" + i, { periodSeconds: seconds });
  const check = (ok: boolean, name: string, detail?: unknown) => {
    if (ok) return;
    const entry = (reports[name] ??= {
      count: 0,
      first: { seed: g.seed, tick: g.tick, period: g.period, phase: g.phase, detail },
    });
    entry.count++;
  };
  let maxIdle = 0,
    activeSeconds = 0;
  while (g.phase !== "final" && g.tick < 100000) {
    if (g.phase === "play") activeSeconds++;
    step(g);
    check(
      Number.isFinite(g.puck.x + g.puck.y + g.puck.z + g.puck.vx + g.puck.vy) &&
        Math.hypot(Math.max(0, Math.abs(g.puck.x) - 72), Math.max(0, Math.abs(g.puck.y) - 14.5)) <=
          28.15,
      "puck outside",
      g.puck,
    );
    if (g.phase !== "play") continue;
    const p = g.puck.owner;
    check(p < 0 || g.active[side(p)].includes(p), "owner missed", p);
    for (const s of sides) {
      const on = g.active[s];
      check(g.strength[s] >= 3 && g.strength[s] <= 5, "manpower", g.strength);
      check(on.length === g.strength[s] + 1, "head count", { on, strength: g.strength });
      check(
        new Set(on).size === on.length && on.every((j) => side(j) === s),
        "duplicate player",
        on,
      );
      check(on.filter((j) => j % 20 >= 18).length <= 1, "two goalies", on);
      check(!g.penalties.some((v) => on.includes(v.i)), "on ice under penalty", on);
      check(!g.ejected.some((i) => on.includes(i)), "ejected on ice", on);
      for (const j of on) {
        const q = g.players[j];
        check(q.energy >= 0 && q.energy <= 1, "energy", q.energy);
        check(
          Number.isFinite(q.x + q.y + q.vx + q.vy) &&
            Math.hypot(Math.max(0, Math.abs(q.x) - 72), Math.max(0, Math.abs(q.y) - 14.5)) <= 28.15,
          "outside",
          q,
        );
      }
    }
    maxIdle = Math.max(maxIdle, g.loose);
  }
  check(g.tick < 100000, "stuck");
  check(g.score[0] !== g.score[1], "tied");
  const won = g.score[0] > g.score[1] ? 0 : 1;
  for (const s of sides) {
    const roster = g.stats.slice(s * 20, s * 20 + 20);
    const tallies = g.goals.filter((q) => side(q.player) === s);
    const against = g.goals.filter((q) => side(q.player) !== s && q.type !== "EN");
    const empty = g.goals.filter((q) => side(q.player) !== s && q.type === "EN");
    const sa = roster.reduce((n, r) => n + r.against, 0),
      sv = roster.reduce((n, r) => n + r.saves, 0);
    const scored = roster.reduce((n, r) => n + r.goals, 0);
    check(
      scored === tallies.length && scored === g.periods.reduce((n, p) => n + p[s], 0),
      "scorer",
    );
    check(scored + Number(g.attempts[0] > 0 && won === s) === g.score[s], "winner");
    check(g.shots[s] === roster.reduce((n, r) => n + r.shots, 0), "skater shots");
    check(
      roster.reduce((n, r) => n + r.assists, 0) ===
        tallies.reduce((n, q) => n + q.helpers.length, 0),
      "helpers",
    );
    check(sa === g.shots[1 - s] - empty.length && sa === sv + against.length, "goalie shots", {
      sa,
      sv,
      actual: g.shots[1 - s],
      empty,
      against,
    });
    check(roster.reduce((n, r) => n + r.toi, 0) <= activeSeconds * 1.2 + 0.01, "ice time");
    goals[s] += scored;
    shots[s] += g.shots[s];
  }
  hits += g.events.filter((e) => e.kind === "hit").length;
  fights +=
    g.events.filter((e) => e.kind === "penalty" && e.text.includes(" · Fighting · ")).length / 2;
  penalties += g.events.filter((e) => e.kind === "penalty").length;
  bench += g.events.filter((e) => e.kind === "penalty" && e.text.includes("Too many men")).length;
  ejections += g.ejected.length;
  wins[won]++;
  overtime += Number(g.period > 3);
  shootout += Number(g.attempts[0] > 0);
  ticks += g.tick;
  events += g.events.length;
  if (i < 3)
    console.log({ seed: g.seed, hash: eventHash(g), maxIdle, score: g.score, shots: g.shots });
}
console.log(
  JSON.stringify(
    {
      games,
      seconds,
      reverse,
      wins,
      goals,
      shots,
      overtime,
      shootout,
      ticks,
      events,
      fights,
      hits,
      penalties,
      bench,
      ejections,
      reports,
    },
    null,
    2,
  ),
);
if (Object.keys(reports).length) process.exitCode = 1;
