/**
 * Independent seeded simulation audit. No engine hooks, clocks or side effects
 * inside the simulation. See docs/realism.md for the population and units.
 */
import { fork } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fnv1a } from "@blipit/sports-core/hash";
import { makeLeague } from "@blipit/league";
import { start, step, coach, dir, side, type Game } from "@blipit/engine";

type Row = Record<string, number>;
type Failure = { pair: number; flip: number; tick: number; reason: string };
const sides = [0, 1] as const;
const errors: Failure[] = [];
const fingerprint = () =>
  fnv1a(
    ["packages/engine/src", "packages/league/src"]
      .map((dir) =>
        readdirSync(dir)
          .filter((name) => name.endsWith(".ts") && !name.includes(".test."))
          .sort()
          .map((name) => readFileSync(dir + "/" + name, "utf8").replaceAll(/\s+/g, ""))
          .join(""),
      )
      .join(""),
  );
function observe(g: Game, pair: number, flip: number): Row {
  let stuck = 0,
    peek = 0,
    longest = 0,
    pucks = 0,
    behind = 0,
    space = 0,
    pinch = 0,
    cover = 0,
    kill = 0,
    slot = 0,
    track = 0,
    screen = 0,
    reads = 0,
    blind = 0;
  let change = 0,
    trailing = 0,
    lead = 0,
    riskTrail = 0,
    riskLead = 0,
    exit = 0,
    skating = 0,
    groupChase = 0,
    teams = 0;
  let speed = 0,
    shotDistance = 0,
    shotRanges = 0,
    rapid = 0,
    turnovers = 0,
    previous = -100,
    retrievals = 0,
    solo = 0,
    fatigue = 0,
    late = 0,
    free = 0;
  let inspected = 0,
    elapsed = 0;
  let close = 0,
    triple = 0,
    slotZone = 0,
    slotZoneCovered = 0,
    cage = 0,
    within = 0,
    post = 0,
    screenSaves = 0,
    pulled = 0,
    puckSpeed = 0,
    physicalExits = 0;
  let toCarrier = 0,
    keeperPlays = 0,
    trapezoid = 0,
    keeperPasses = 0,
    keeperRims = 0,
    keeperConnected = 0,
    keeperRebounds = 0,
    passRetained = 0,
    givebacks = 0,
    breakups = 0,
    reversals = 0,
    observed = 0,
    stagnant = 0,
    pieces = 0,
    distSum = 0;
  let longestSlot = -1,
    longestAt = -1,
    prior = -2,
    priorTick = -2,
    previousActive = -1;
  const moments = new Map<number, { tick: number; vx: number; vy: number; x: number; y: number }>();
  const reported = new Set<string>();
  const audit: Row = {
    contacts: 0,
    ankle: 0,
    low: 0,
    high: 0,
    totalHeight: 0,
    totalLateral: 0,
    maxLateral: 0,
    glove: 0,
    blocker: 0,
    chest: 0,
    stick: 0,
    pad: 0,
    gloveRebounds: 0,
    blockerRebounds: 0,
    chestRebounds: 0,
    stickRebounds: 0,
    padRebounds: 0,
    reboundLift: 0,
    reboundSpeed: 0,
    releaseMph: 0,
    releaseMax: 0,
    releases: 0,
    retreat: 0,
    recoverInside: 0,
    dekes: 0,
    quickShots: 0,
    awayRush: 0,
    homeRush: 0,
    awayRushGoals: 0,
    homeRushGoals: 0,
    awayTips: 0,
    homeTips: 0,
    rushGoals: 0,
    rushShots: 0,
  };
  const fightTicks = new Set<number>();
  const fail = (reason: string) => {
    if (reported.has(reason)) return;
    errors.push({ pair, flip, tick: g.tick, reason });
    reported.add(reason);
  };
  while (g.phase !== "final") {
    if (g.tick >= 500000) {
      fail("stalled");
      break;
    }
    step(g);
    // A cover can end the play on the tick of the impact.
    const c = g.saveContact;
    if (c && c.tick === g.tick) {
      const goalie = g.players[c.goalie];
      const player = g.teams[goalie.side].players[goalie.slot];
      const offset = (c.y - goalie.y) * dir(g, goalie.side) * (player.hand === "L" ? -1 : 1);
      const piece = goalie.trace.split(" · ")[1];
      if (!["glove", "blocker", "pad", "chest", "stick"].includes(piece))
        fail("missing save surface");
      if ((piece === "glove" && offset <= 0) || (piece === "blocker" && offset > 0))
        fail("wrong catching side");
      if (
        !Number.isFinite(c.x + c.y + c.z) ||
        c.z < 0 ||
        c.z > 4.5 ||
        Math.abs(offset) > (3.36 * player.height) / 72
      )
        fail("out of reach");
      audit.contacts++;
      audit[piece]++;
      if (c.z <= 0.5) audit.ankle++;
      if (c.z <= 1.5) audit.low++;
      if (c.z > 2.5) audit.high++;
      audit.totalHeight += c.z;
      audit.totalLateral += Math.abs(offset);
      audit.maxLateral = Math.max(audit.maxLateral, Math.abs(offset));
      if (c.response === "rebound") {
        audit[piece + "Rebounds"]++;
        if (g.phase === "play") {
          const p = g.puck;
          if (p.z !== c.z || p.x !== c.x || p.y !== c.y || p.vx * c.x >= 0)
            fail("disconnected rebound");
          audit.reboundSpeed += Math.hypot(p.vx, p.vy, p.vz);
          audit.reboundLift += p.vz;
        }
      }
    }
    if (g.flight === "shot" && g.tick === g.releaseAt) {
      const p = g.puck;
      const mph = (Math.hypot(p.vx, p.vy, p.vz) * 3600) / 5280;
      audit.releases++;
      audit.releaseMph += mph;
      audit.releaseMax = Math.max(audit.releaseMax, mph);
    }
    if (g.phase !== "play") continue;
    const { active, puck, players } = g;
    if (!Number.isFinite(puck.x + puck.y + puck.z)) fail("puck nonfinite");
    if (puck.owner >= 0 && !active[side(puck.owner)].includes(puck.owner)) fail("bench possession");
    if (puck.owner >= 0 && puck.owner % 20 >= 18) {
      const x = puck.x * dir(g, side(puck.owner));
      if (x > 0 || (x < -89 && Math.abs(puck.y) > 11 + ((-89 - x) * 3) / 11))
        fail("restricted goalie touch");
      if (g.held > 4) fail("goalie delayed play");
      if (g.held === 0) {
        keeperPlays++;
        if (x < -89) trapezoid++;
      }
    }
    if (g.flight === "rebound" && !g.loose) keeperRebounds++;
    if (puck.owner < 0) free++;
    elapsed++;
    if (g.tick > previousActive + 1) prior = -2;
    if (g.puck.owner >= 0) {
      if (prior !== puck.owner) {
        if (g.tick - priorTick <= 5 && prior >= 0 && side(prior) !== side(puck.owner)) givebacks++;
        priorTick = g.tick;
        pieces++;
      }
      prior = puck.owner;
    }
    previousActive = g.tick;
    puckSpeed = Math.max(puckSpeed, puck.vx * puck.vx + puck.vy * puck.vy + puck.vz * puck.vz);
    stuck = Math.max(stuck, g.loose);
    peek = Math.max(peek, g.held);
    if (g.tick % 5 !== 0) continue;
    inspected++;
    if (Math.abs(puck.x) > 89) behind++;
    for (const s of sides) {
      const roster = active[s];
      let chasers = 0,
        guards = 0,
        near = 0,
        dangerCover = 0;
      const ends = dir(g, s);
      if (!roster.some((i) => players[i].slot >= 18)) pulled++;
      const advantage = g.strength[s] - g.strength[1 - s];
      if (g.phase === "play")
        for (const i of roster)
          if (
            players[i].shift > 0 &&
            players[i].shift <= 5 &&
            players[i].slot < 18 &&
            players[i].x * players[i].x < 35 * 35 &&
            players[i].y < -15
          )
            physicalExits++;
      if (roster.length !== g.strength[s] + 1 || g.strength[s] < 3 || g.strength[s] > 5)
        fail("manpower");
      if (g.period === 3 && g.clock < 300 && g.score[s] !== g.score[1 - s]) late++;
      const short =
        advantage < 0 && puck.x * dir(g, s) < -25 && puck.owner >= 0 && side(puck.owner) !== s;
      const seen = roster.length;
      for (let j = 0; j < seen; j++) {
        const i = roster[j],
          p = players[i];
        if (side(i) !== s || roster.indexOf(i) !== j) fail("duplicate or wrong team");
        if (g.penalties.some((v) => v.i === i) || g.ejected?.includes(i)) fail("ineligible skater");
        if (!Number.isFinite(p.x + p.y + p.energy + p.vx + p.vy)) fail("nonfinite actor");
        if (p.slot >= 18) {
          if (p.intent === "track screen") track++;
          if (p.intent === "seal post") post++;
          if (puck.x * ends < -25 && p.intent !== "change") {
            cage++;
            if ((89 + p.x * ends) ** 2 + p.y ** 2 <= 10 ** 2) within++;
          }
          continue;
        }
        if ((p.x - puck.x) ** 2 + (p.y - puck.y) ** 2 < 8 ** 2) near++;
        if (p.x * ends < -55 && Math.abs(p.y) < 18) dangerCover++;
        const last = moments.get(i);
        if (last && last.tick === g.tick - 5 && p.shift > 5) {
          const sq = (last.x - p.x) ** 2 + (last.y - p.y) ** 2;
          observed++;
          if (sq < 0.25) stagnant++;
          distSum += Math.sqrt(sq);
          const dot = p.vx * last.vx + p.vy * last.vy;
          const a = p.vx ** 2 + p.vy ** 2,
            b = last.vx ** 2 + last.vy ** 2;
          if (a > 100 && b > 100 && dot < 0 && 4 * dot * dot > a * b) reversals++;
        }
        moments.set(i, { tick: g.tick, vx: p.vx, vy: p.vy, x: p.x, y: p.y });
        if (p.energy < 0.32) fatigue++;
        if (p.intent === "pressure" || p.intent === "retrieve") chasers++;
        if (p.intent === "create space") space++;
        if (p.intent === "pinch") pinch++;
        if (p.intent === "hold gap") audit.retreat++;
        if (p.intent === "recover inside") audit.recoverInside++;
        if (p.intent === "cover pinch") cover++;
        if (p.intent === "protect slot") guards++;
        if (p.intent === "screen") screen++;
        if (p.intent === "change") change++;
        if (p.intent === "retrieve") retrievals++;
        if (p.trace.includes("last sighting")) blind++;
        if (p.trace.includes("puck seen")) reads++;
        if (g.period === 3 && g.clock < 300 && advantage === 0 && g.score[s] !== g.score[1 - s]) {
          const risk = Number(p.trace.split("risk ").at(-1));
          if (Number.isFinite(risk)) {
            if (g.score[s] > g.score[1 - s]) {
              riskLead += risk;
              lead++;
            } else {
              riskTrail += risk;
              trailing++;
            }
          }
        }
        if (p.shift > longest) {
          longest = p.shift;
          longestSlot = i;
          longestAt = g.tick;
        }
        speed = Math.max(speed, p.vx * p.vx + p.vy * p.vy);
        skating++;
      }
      if (near >= 2) close++;
      if (near >= 3) triple++;
      if (puck.x * ends < -55 && puck.owner >= 0 && side(puck.owner) !== s) {
        slotZone++;
        if (dangerCover > 0) slotZoneCovered++;
      }
      if (short) {
        kill++;
        if (guards >= 2) slot++;
      }
      teams++;
      if (chasers > 1) groupChase++;
      if (chasers === 1) solo++;
    }
    if (puck.owner >= 0) pucks++;
  }
  const counts: Row = {};
  let icing = 0,
    offside = 0,
    tied = 0,
    freeze = 0,
    fights = 0;
  let target = -1,
    onRush = false,
    from = -1,
    transfers = 0,
    rapidTransfer = 0,
    lastTransfer = -10,
    settled = 0;
  for (const e of g.events) {
    counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    if (e.kind === "whistle") {
      if (/icing/i.test(e.text)) icing++;
      if (/offside/i.test(e.text)) offside++;
      if (/tied up/i.test(e.text)) tied++;
      if (/covered/i.test(e.text)) freeze++;
    }
    if (e.kind === "penalty" && /fighting/i.test(e.text)) {
      fights++;
      fightTicks.add(e.tick);
    }
    if (e.kind === "save" && /traffic/i.test(e.text)) screenSaves++;
    if (e.kind === "carry" && side(e.player) === side(e.other)) settled++;
    if (e.kind === "takeaway" || (e.kind === "carry" && side(e.player) !== side(e.other))) {
      transfers++;
      if (e.tick - lastTransfer < 5) rapidTransfer++;
      lastTransfer = e.tick;
    }
    if (e.kind === "pass") {
      if (e.player % 20 >= 18) keeperPasses++;
      target = e.other;
      from = e.player;
    } else if (e.kind === "carry") {
      if (e.player === target && e.other === from) toCarrier++;
      if (from % 20 >= 18 && e.player === target && e.other === from) keeperConnected++;
      if (from >= 0 && side(e.player) === side(from)) passRetained++;
      target = from = -1;
    } else if (e.kind === "takeaway") {
      if (/intercept/i.test(e.text)) breakups++;
      target = from = -1;
    } else if (["whistle", "faceoff", "dump", "shot"].includes(e.kind)) target = from = -1;
    if (e.kind === "dump" && e.player % 20 >= 18) keeperRims++;
    if (e.kind === "shot") {
      onRush = /dekes and shoots|shoots on a breakaway/.test(e.text);
      if (onRush) {
        audit[e.side === 0 ? "awayRush" : "homeRush"]++;
        if (e.text.includes("dekes")) audit.dekes++;
        else audit.quickShots++;
      }
      shotRanges++;
      shotDistance += Math.sqrt((89 - Math.abs(e.x)) ** 2 + e.y * e.y);
    }
    if (e.kind === "tip") audit[e.side === 0 ? "awayTips" : "homeTips"]++;
    if (onRush && (e.kind === "save" || e.kind === "goal")) {
      audit.rushShots++;
      if (e.kind === "goal") {
        audit.rushGoals++;
        audit[e.side === 0 ? "awayRushGoals" : "homeRushGoals"]++;
      }
    }
    if (onRush && !["shot", "tip", "change"].includes(e.kind)) onRush = false;
    if (e.kind === "takeaway") {
      turnovers++;
      if (e.tick - previous < 5) rapid++;
      previous = e.tick;
    }
    if (e.kind === "change") exit++;
  }
  const skaters = g.stats.filter((_, i) => i % 20 < 18),
    goalies = g.stats.filter((_, i) => i % 20 >= 18);
  const faced = goalies.reduce((n, s) => n + s.against, 0),
    saves = goalies.reduce((n, s) => n + s.saves, 0);
  const shifts = skaters.reduce((n, s) => n + s.shifts, 0),
    totalTime = skaters.reduce((n, s) => n + s.toi, 0);
  const shots = g.shots[0] + g.shots[1],
    goals = g.goals.length,
    en = g.goals.filter((goal) => goal.type === "EN").length;
  if (g.score[0] === g.score[1] || counts.final !== 1) fail("not exactly one winner");
  if (
    shots !== faced + en ||
    shots !== g.stats.reduce((n, s) => n + s.shots, 0) ||
    shots !== saves + goals
  )
    fail("shot accounting");
  if (
    goals !== g.stats.reduce((n, s) => n + s.goals, 0) ||
    goals + Number(g.shootout.some(Boolean)) !== g.score[0] + g.score[1]
  )
    fail("goal accounting");
  return {
    pair,
    flip,
    goals,
    shots,
    away: g.score[0],
    home: g.score[1],
    homeWin: Number(g.score[1] > g.score[0]),
    awayShots: g.shots[0],
    homeShots: g.shots[1],
    faceoffs: counts.faceoff ?? 0,
    ...audit,
    tips: counts.tip ?? 0,
    shotsAttempted: shotRanges,
    shotDistance: shotDistance / Math.max(1, shotRanges),
    faced,
    saves,
    sv: saves / Math.max(1, faced),
    penalties: counts.penalty ?? 0,
    fights,
    bouts: fightTicks.size,
    transfers,
    rapidTransfer,
    settled,
    emptyNet: en,
    // An empty-net goal can also earn a power-play or shorthanded credit.
    // Its single display label only records EN.
    power: g.stats.reduce((n, p) => n + p.pp, 0),
    short: g.stats.reduce((n, p) => n + p.sh, 0),
    passes: counts.pass ?? 0,
    carries: counts.carry ?? 0,
    hits: counts.hit ?? 0,
    blocks: counts.block ?? 0,
    turnovers,
    rapid,
    icing,
    offside,
    freeze,
    whistles: counts.whistle ?? 0,
    tied,
    ot: +(g.period > 3),
    shootout: +g.shootout.some(Boolean),
    shifts,
    meanShift: totalTime / Math.max(1, shifts),
    maxShift: longest / 5,
    changes: exit,
    maxLoose: stuck / 5,
    maxCarry: peek / 5,
    maxSpeed: Math.sqrt(speed),
    longestSlot,
    longestAt,
    close,
    triple,
    slotZone,
    slotZoneCovered,
    cage,
    within,
    post,
    keeperPlays,
    trapezoid,
    keeperPasses,
    keeperRims,
    keeperConnected,
    keeperRebounds,
    keeperShots: goalies.reduce((n, s) => n + s.shots, 0),
    keeperGoals: goalies.reduce((n, s) => n + s.goals, 0),
    screenSaves,
    pulled,
    puckSpeed: Math.sqrt(puckSpeed),
    physicalExits,
    toCarrier,
    passRetained,
    givebacks,
    breakups,
    reversals,
    observed,
    stagnant,
    pieces,
    distSum,
    inspected,
    teams,
    skating,
    free: free / elapsed,
    behind,
    pucks,
    space,
    pinch,
    cover,
    screen,
    track,
    kill,
    slot,
    solo,
    groupChase,
    retrievals,
    reads,
    blind,
    fatigue,
    change,
    late,
    riskLead,
    lead,
    riskTrail,
    trailing,
  };
}
const variants = ["shot", "reflexes", "aggression", "creativity", "fatigue", "strategy"] as const;
type Variant = (typeof variants)[number];
function make(pair: number, flip: number) {
  const teams = makeLeague("clubs-" + pair, 2, "Mix", 80);
  return start(teams[flip], teams[1 - flip], "realism-" + pair);
}
function compare(i: number, variant: Variant, high: boolean): Row {
  const game = make(100000 + i, 0);
  const starter = game.teams[0].starter,
    scorer = game.teams[0].players[0],
    goalie = game.teams[0].players[starter];
  const number = high ? 95 : 38;
  if (variant === "shot") {
    scorer.skating = 65;
    scorer.passing = 65;
    scorer.awareness = 68;
    scorer.shot = number;
  } else if (variant === "reflexes") {
    goalie.skating = 65;
    goalie.passing = 65;
    goalie.awareness = 68;
    goalie.reflexes = number;
  } else if (variant === "aggression" || variant === "creativity") scorer[variant] = number;
  else if (variant === "fatigue") game.players[0].energy = high ? 1 : 0.14;
  else if (!coach(game, 0, { strategy: high ? "Attack" : "Protect" }))
    throw Error("Rejected strategy");
  let moved = 0,
    engaged = 0,
    passes = 0,
    press = 0;
  while (game.phase !== "final" && game.tick < 500000) {
    step(game);
    if (game.phase !== "play") continue;
    const p = game.players[0];
    if (game.active[0].includes(0) && game.tick < 185) {
      moved += Math.sqrt(p.vx * p.vx + p.vy * p.vy) * 0.2;
      if (game.puck.owner === 0) engaged += 0.2;
    }
    if (game.tick % 5 === 0)
      for (const j of game.active[0]) if (game.players[j].intent === "pinch") press++;
  }
  if (game.phase !== "final") throw Error("Experiment stalled");
  for (const e of game.events) if (e.kind === "pass" && e.player === 0) passes++;
  const p = game.stats[0],
    goal = game.stats[starter];
  return {
    high: +high,
    i,
    variant: variants.indexOf(variant),
    shots: p.shots,
    goals: p.goals,
    hits: p.hits,
    pim: p.pim,
    passes,
    sv: goal.saves / Math.max(1, goal.against),
    moved,
    engaged,
    press,
    teamShots: game.shots[0],
    teamGoals: game.score[0],
  };
}

function summary(rows: Row[]) {
  const out: Record<string, Row> = {};
  if (!rows.length) return out;
  for (const key of Object.keys(rows[0])) {
    const sorted = rows.map((r) => r[key]).sort((a, b) => a - b);
    const q = (p: number) => sorted[Math.floor((sorted.length - 1) * p)];
    const sum = sorted.reduce((a, b) => a + b, 0);
    out[key] = {
      min: sorted[0],
      p05: q(0.05),
      p50: q(0.5),
      p95: q(0.95),
      max: sorted.at(-1)!,
      mean: sum / rows.length,
      sum,
    };
  }
  return out;
}
type Results = { rows: Row[]; experiments: Row[]; errors: Failure[]; version: string };
// Report every preselected response, including effects too small to separate
// from noise. Pairing is by world seed and intervention, never by team score.
function paired(experiments: Row[]) {
  const outcomes: Record<Variant, string[]> = {
    shot: ["shots", "goals"],
    reflexes: ["sv"],
    aggression: ["hits", "pim"],
    creativity: ["passes"],
    fatigue: ["moved", "engaged"],
    strategy: ["press", "teamShots", "teamGoals"],
  };
  return variants.flatMap((variant, index) => {
    const selected = experiments.filter((row) => row.variant === index);
    const low = new Map(selected.filter((row) => row.high === 0).map((row) => [row.i, row]));
    const high = selected.filter((row) => row.high === 1);
    const n = high.length;
    if (n === 0) return [];
    return outcomes[variant].map((metric) => {
      const diff = high.map((row) => row[metric] - low.get(row.i)![metric]);
      const delta = diff.reduce((sum, x) => sum + x, 0) / n;
      const twoSE =
        n > 1
          ? 2 * Math.sqrt(diff.reduce((sum, x) => sum + (x - delta) ** 2, 0) / (n * (n - 1)))
          : null;
      return {
        variant,
        metric,
        n,
        delta,
        twoSE,
        positive: diff.filter((d) => d > 0).length,
        ties: diff.filter((d) => d === 0).length,
      };
    });
  });
}
const jobs = 3;
async function main() {
  const count = Number(process.argv[2] ?? 1000),
    pairs = Number(process.argv[3] ?? 60),
    output = process.argv[4],
    offset = Number(process.argv[5] ?? 0);
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(offset + Math.max(count, pairs) + 100000)
  )
    throw RangeError("Use a nonnegative offset within the safe integer range");
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(pairs) || pairs < 0)
    throw RangeError("Use a positive pair count and a nonnegative matched-seed count");
  const at = performance.now();
  if (process.send) {
    const version = fingerprint();
    const rows: Row[] = [],
      experiments: Row[] = [];
    const first = offset + Number(process.argv[6]);
    for (let i = first; i < offset + count; i += jobs) {
      for (const flip of [0, 1]) rows.push(observe(make(i, flip), i, flip));
      if (i % 100 === 0)
        console.error(
          "through pair",
          i,
          "sample",
          rows.at(-1)?.goals,
          rows.at(-1)?.shots,
          "errors",
          errors.slice(0, 3),
        );
    }
    for (let i = first; i < offset + pairs; i += jobs)
      for (const v of variants)
        for (const high of [true, false]) experiments.push(compare(i, v, high));
    process.send({ rows, experiments, errors, version });
    return;
  }
  const batches = await Promise.all(
    Array.from(
      { length: jobs },
      (_, i) =>
        new Promise<Results>((resolve, reject) => {
          const child = fork(
            fileURLToPath(import.meta.url),
            [String(count), String(pairs), output ?? "", String(offset), String(i)],
            { execArgv: ["--import", "tsx"] },
          );
          child.on("message", (data: Results) => resolve(data));
          child.on("error", reject);
          child.on("exit", (code) => {
            if (code !== 0) reject(Error("Worker exit " + code));
          });
        }),
    ),
  );
  const rows = batches.flatMap((b) => b.rows).sort((a, b) => a.pair - b.pair || a.flip - b.flip);
  const experiments = batches.flatMap((b) => b.experiments);
  const failures = batches.flatMap((b) => b.errors);
  const versions = [...new Set(batches.map((b) => b.version))];
  const distribution = summary(rows);
  const tests = Object.fromEntries(
    variants.map((v, k) => {
      const selected = experiments.filter((r) => r.variant === k);
      return [
        v,
        [0, 1].map((high) =>
          Object.fromEntries(
            Object.entries(summary(selected.filter((r) => r.high === high))).map(([k, r]) => [
              k,
              r.mean,
            ]),
          ),
        ),
      ];
    }),
  );
  const extremes = Object.fromEntries(
    [
      "goals",
      "shots",
      "maxShift",
      "emptyNet",
      "rapidTransfer",
      "transfers",
      "reversals",
      "maxLoose",
    ].map((metric) => {
      const { pair, flip } = rows.find((row) => row[metric] === distribution[metric].max)!;
      return [metric, { pair, flip, value: distribution[metric].max }];
    }),
  );
  const ms = Math.round(performance.now() - at);
  const report = {
    offset,
    versions,
    ms,
    count: rows.length,
    experimentCount: experiments.length,
    distribution,
    extremes,
    tests,
    paired: paired(experiments),
  };
  console.log(JSON.stringify({ ...report, failures: failures.length }, null, 2));
  if (output) writeFileSync(output, JSON.stringify({ ...report, rows, experiments, failures }));
  if (failures.length || versions.length !== 1) process.exitCode = 1;
}
void main();
