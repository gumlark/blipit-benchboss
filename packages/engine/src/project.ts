import { nightPlan, shouldPull } from "./coach";
import { rngFor } from "./random";
import type { Counts, LeagueRates, Rates, Side, SkaterCard, Strategy, TapeEvent } from "./types";

const PERIOD = 20 * 60;
const OT = 5 * 60;
const REG = PERIOD * 3;

const SHOTS = ["wrist", "snap", "slap", "backhand", "tip-in", "wrap-around"] as const;
const CALLED = ["holding", "tripping", "hooking", "slashing", "interference", "roughing", "high-sticking", "cross-checking", "boarding", "delay-of-game"] as const;

export type ProjectInput = {
  seed: number;
  home: Rates;
  away: Rates;
  league: LeagueRates;
  strategy?: Partial<Record<Side, Strategy>>;
};

export type NarrateInput = ProjectInput & {
  counts: Counts;
  skaters: Record<Side, SkaterCard[]>;
  goalies: Record<Side, number | undefined>;
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const other = (side: Side): Side => (side === "home" ? "away" : "home");

const tune = (rates: Rates, strategy: Strategy | undefined): Rates => {
  if (strategy === "aggressive") {
    return { ...rates, gf: rates.gf * 1.06, ga: rates.ga * 1.05, sf: rates.sf * 1.08, pen: rates.pen * 1.15, hits: rates.hits * 1.1 };
  }
  if (strategy === "defensive") {
    return { ...rates, gf: rates.gf * 0.96, ga: rates.ga * 0.9, sf: rates.sf * 0.94, pen: rates.pen * 0.88 };
  }
  if (strategy === "trap") {
    return { ...rates, gf: rates.gf * 0.93, ga: rates.ga * 0.88, sf: rates.sf * 0.86, pen: rates.pen * 0.84, hits: rates.hits * 1.08 };
  }
  return rates;
};

const poisson = (mean: number, rng: () => number): number => {
  if (mean <= 0) return 0;
  const limit = Math.exp(-mean);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng();
  } while (p > limit && k < 90);
  return k - 1;
};

const binomial = (n: number, p: number, rng: () => number): number => {
  let hits = 0;
  for (let i = 0; i < n; i++) if (rng() < p) hits += 1;
  return hits;
};

const pick = <T,>(items: T[], weight: (item: T) => number, rng: () => number): T | undefined => {
  if (!items.length) return undefined;
  let total = 0;
  for (const item of items) total += Math.max(0.2, weight(item));
  let cursor = rng() * total;
  for (const item of items) {
    cursor -= Math.max(0.2, weight(item));
    if (cursor <= 0) return item;
  }
  return items[items.length - 1];
};

const clock = (left: number) => {
  const safe = Math.max(0, left);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
};

const at = (gameSecond: number): { p: number; pt: "REG" | "OT"; tr: string } => {
  if (gameSecond >= REG) {
    const left = OT - (gameSecond - REG);
    return { p: 4, pt: "OT", tr: clock(left) };
  }
  const p = Math.floor(gameSecond / PERIOD) + 1;
  return { p, pt: "REG", tr: clock(PERIOD - (gameSecond % PERIOD)) };
};

const sitOf = (away: number, home: number, awayGoalie = 1, homeGoalie = 1) =>
  `${away}${awayGoalie}${home}${homeGoalie}`;

const regulationGoals = (rate: number, league: LeagueRates) =>
  Math.max(1.15, rate - league.otShare / 2);

export const projectCounts = (input: ProjectInput): Counts => {
  const rng = rngFor(input.seed);
  const league = input.league;
  const home = tune(input.home, input.strategy?.home);
  const away = tune(input.away, input.strategy?.away);
  const regLeague = Math.max(1.5, regulationGoals(league.gf, league));
  const hGf = clamp(
    regLeague * (regulationGoals(home.gf, league) / regLeague) * (away.ga / league.gf) + league.homeEdge,
    1.2,
    5.6,
  );
  const aGf = clamp(
    regLeague * (regulationGoals(away.gf, league) / regLeague) * (home.ga / league.gf) - league.homeEdge,
    1.2,
    5.6,
  );
  const hSf = clamp(league.sf * (home.sf / league.sf) * (away.sa / league.sf), 18, 42);
  const aSf = clamp(league.sf * (away.sf / league.sf) * (home.sa / league.sf), 18, 42);
  const shots = {
    home: Math.max(10, poisson(hSf, rng)),
    away: Math.max(10, poisson(aSf, rng)),
  };
  const goals = {
    home: binomial(shots.home, clamp(hGf / hSf, 0.05, 0.16), rng),
    away: binomial(shots.away, clamp(aGf / aSf, 0.05, 0.16), rng),
  };
  const pens = {
    home: poisson(home.pen, rng),
    away: poisson(away.pen, rng),
  };
  const ppPct = (side: Rates) => clamp(side.ppg / Math.max(league.pen, 0.5), 0.08, 0.38);
  const ppg = {
    home: Math.min(goals.home, binomial(pens.away, ppPct(home), rng)),
    away: Math.min(goals.away, binomial(pens.home, ppPct(away), rng)),
  };
  const shg = {
    home: Math.min(goals.home - ppg.home, poisson(home.shg, rng)),
    away: Math.min(goals.away - ppg.away, poisson(away.shg, rng)),
  };
  let outcome: Counts["outcome"] = "REG";
  let extraWinner: Side | null = null;
  const scoreboard = { ...goals };
  if (goals.home === goals.away) {
    const homeShare = hGf / (hGf + aGf);
    if (rng() < league.otOfExtra) {
      outcome = "OT";
      extraWinner = rng() < homeShare ? "home" : "away";
      scoreboard[extraWinner] += 1;
    } else {
      outcome = "SO";
      const lean = clamp(0.5 + (homeShare - 0.5) * 0.6, 0.4, 0.6);
      extraWinner = rng() < lean ? "home" : "away";
      scoreboard[extraWinner] += 1;
    }
  }
  const faceoffs = Math.max(40, poisson(league.faceoffs, rng));
  const foP = clamp(home.fo / Math.max(0.01, home.fo + away.fo), 0.42, 0.58);
  const homeFaceoffs = binomial(faceoffs, foP, rng);
  return {
    goals,
    shots,
    miss: { home: poisson(home.miss, rng), away: poisson(away.miss, rng) },
    blocked: { home: poisson(home.blocked, rng), away: poisson(away.blocked, rng) },
    hits: { home: poisson(home.hits, rng), away: poisson(away.hits, rng) },
    pens,
    ppg,
    shg,
    faceoffs,
    faceoffWins: { home: homeFaceoffs, away: faceoffs - homeFaceoffs },
    outcome,
    extraWinner,
    scoreboard,
  };
};

type Draft = TapeEvent & { t: number };

const uniqueTimes = (n: number, rng: () => number, lo: number, hi: number, used: Set<number>) => {
  const out: number[] = [];
  let guard = 0;
  while (out.length < n && guard < n * 40 + 20) {
    guard += 1;
    const t = lo + Math.floor(rng() * Math.max(1, hi - lo));
    if (used.has(t)) continue;
    used.add(t);
    out.push(t);
  }
  return out;
};

const duration = (rates: Rates, rng: () => number) => {
  const avg = rates.pim / Math.max(rates.pen, 1);
  return rng() < clamp((avg - 2) / 2, 0, 0.35) ? 4 : 2;
};

export const narrate = (input: NarrateInput): TapeEvent[] => {
  const rng = rngFor(input.seed ^ 0x9e3779b9);
  const counts = input.counts;
  const used = new Set<number>();
  const drafts: Draft[] = [];
  const windows: { side: Side; start: number; end: number }[] = [];

  (["home", "away"] as const).forEach((side) => {
    const times = uniqueTimes(counts.pens[side], rng, 30, REG - 20, used);
    times.forEach((t) => {
      const dur = duration(side === "home" ? input.home : input.away, rng) * 60;
      windows.push({ side, start: t, end: Math.min(REG - 1, t + dur) });
      const skater = pick(input.skaters[side], (p) => p.pim + 1, rng);
      drafts.push({
        t,
        ...at(t),
        k: "penalty",
        side,
        pid: skater?.id,
        pen: CALLED[Math.floor(rng() * CALLED.length)],
        dur: dur / 60,
      });
    });
  });

  const inWindow = (side: Side) => windows.filter((w) => w.side === side);
  const placeSpecial = (side: Side, n: number, kind: "pp" | "sh") => {
    const mine = kind === "pp" ? inWindow(other(side)) : inWindow(side);
    const times: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!mine.length) break;
      const window = mine[Math.floor(rng() * mine.length)]!;
      const span = Math.max(1, window.end - window.start - 8);
      let t = window.start + 8 + Math.floor(rng() * span);
      let guard = 0;
      while (used.has(t) && guard < 12) {
        t = window.start + 8 + Math.floor(rng() * span);
        guard += 1;
      }
      used.add(t);
      times.push(t);
    }
    return times;
  };

  const goalTimes: { side: Side; t: number; tag: "pp" | "sh" | "es" }[] = [];
  (["home", "away"] as const).forEach((side) => {
    placeSpecial(side, counts.ppg[side], "pp").forEach((t) => goalTimes.push({ side, t, tag: "pp" }));
    placeSpecial(side, counts.shg[side], "sh").forEach((t) => goalTimes.push({ side, t, tag: "sh" }));
    const rest = counts.goals[side] - goalTimes.filter((g) => g.side === side).length;
    uniqueTimes(Math.max(0, rest), rng, 15, REG - 5, used).forEach((t) =>
      goalTimes.push({ side, t, tag: "es" }),
    );
  });

  const shotTimes: { side: Side; t: number }[] = [];
  (["home", "away"] as const).forEach((side) => {
    const extra = Math.max(0, counts.shots[side] - counts.goals[side]);
    uniqueTimes(extra, rng, 10, REG - 2, used).forEach((t) => shotTimes.push({ side, t }));
  });

  const pushSkater = (side: Side, t: number, k: string, weight: (p: SkaterCard) => number, extra: Partial<TapeEvent> = {}) => {
    const skater = pick(input.skaters[side], weight, rng);
    drafts.push({ t, ...at(t), k, side, pid: skater?.id, ...extra });
  };

  goalTimes.forEach(({ side, t, tag }) => {
    const scorer = pick(input.skaters[side], (p) => p.g + 0.4, rng);
    const mates = input.skaters[side].filter((p) => p.id !== scorer?.id);
    const a1 = rng() < 0.82 ? pick(mates, (p) => p.a + 0.3, rng) : undefined;
    const a2 = a1 && rng() < 0.62 ? pick(mates.filter((p) => p.id !== a1.id), (p) => p.a + 0.2, rng) : undefined;
    const late = t > REG - 120;
    drafts.push({
      t,
      ...at(t),
      k: "goal",
      side,
      pid: scorer?.id,
      a1: a1?.id,
      a2: a2?.id,
      shot: SHOTS[Math.floor(rng() * SHOTS.length)],
      goalie: input.goalies[other(side)],
      en: late && tag === "es" && rng() < 0.45,
      pen: tag === "pp" ? "power-play" : tag === "sh" ? "shorthanded" : undefined,
    });
  });

  shotTimes.forEach(({ side, t }) => {
    pushSkater(side, t, "shot-on-goal", (p) => p.sog + 1, {
      shot: SHOTS[Math.floor(rng() * SHOTS.length)],
      goalie: input.goalies[other(side)],
    });
  });

  (["home", "away"] as const).forEach((side) => {
    uniqueTimes(counts.miss[side], rng, 8, REG - 2, used).forEach((t) =>
      pushSkater(side, t, "missed-shot", (p) => p.sog + 1, { shot: SHOTS[Math.floor(rng() * 4)] }),
    );
    uniqueTimes(counts.blocked[side], rng, 8, REG - 2, used).forEach((t) =>
      pushSkater(side, t, "blocked-shot", (p) => p.sog + 1),
    );
    uniqueTimes(counts.hits[side], rng, 5, REG - 2, used).forEach((t) =>
      pushSkater(side, t, "hit", (p) => (p.pos === "D" ? 2 : 1) + p.pim / 10),
    );
  });

  const faceWins: Side[] = [
    ...Array.from({ length: counts.faceoffWins.home }, () => "home" as const),
    ...Array.from({ length: counts.faceoffWins.away }, () => "away" as const),
  ];
  uniqueTimes(faceWins.length, rng, 0, REG - 1, used).forEach((t, index) => {
    const side = faceWins[index] ?? "home";
    const center = pick(
      input.skaters[side].filter((p) => p.pos === "C" || p.pos === "L" || p.pos === "R"),
      (p) => (p.pos === "C" ? 2 : 0.4) + p.fo,
      rng,
    );
    drafts.push({ t, ...at(t), k: "faceoff", side, pid: center?.id });
  });

  if (counts.outcome === "OT" && counts.extraWinner) {
    const t = REG + 20 + Math.floor(rng() * (OT - 40));
    const side = counts.extraWinner;
    const scorer = pick(input.skaters[side], (p) => p.g + 0.4, rng);
    drafts.push({
      t,
      ...at(t),
      k: "goal",
      side,
      pid: scorer?.id,
      shot: "wrist",
      goalie: input.goalies[other(side)],
      pen: "overtime",
    });
  }

  if (counts.outcome === "SO" && counts.extraWinner) {
    let home = 0;
    let away = 0;
    let round = 0;
    const attempts: { side: Side; goal: boolean }[] = [];
    while (round < 16) {
      round += 1;
      const hg = rng() < 0.3;
      const ag = rng() < 0.3;
      attempts.push({ side: "home", goal: hg }, { side: "away", goal: ag });
      if (hg) home += 1;
      if (ag) away += 1;
      if (round >= 3 && home !== away) break;
    }
    const leader: Side = home === away ? counts.extraWinner : home > away ? "home" : "away";
    if (leader !== counts.extraWinner) {
      const last = [...attempts].reverse().find((a) => a.side === counts.extraWinner);
      const otherLast = [...attempts].reverse().find((a) => a.side !== counts.extraWinner && a.goal);
      if (last && !last.goal) last.goal = true;
      else if (otherLast) otherLast.goal = false;
    }
    attempts.forEach((attempt, index) => {
      const skater = pick(input.skaters[attempt.side], (p) => p.g + p.sog / 20, rng);
      drafts.push({
        t: REG + OT + index,
        p: 5,
        pt: "SO",
        tr: `0:${String((index % 2) + 1).padStart(2, "0")}`,
        k: attempt.goal ? "goal" : "shot-on-goal",
        side: attempt.side,
        pid: skater?.id,
        shot: "wrist",
        goalie: input.goalies[other(attempt.side)],
        pen: "shootout",
      });
    });
  }

  const plan = nightPlan(input.seed);
  for (const change of plan.changes) {
    drafts.push({ t: change.t, ...at(change.t), k: "line-change", side: change.side });
  }
  if (plan.fightAt != null) {
    const fighter = pick(input.skaters[plan.fightSide], (p) => p.pim + 1, rng);
    drafts.push({
      t: plan.fightAt,
      ...at(plan.fightAt),
      k: "fight",
      side: plan.fightSide,
      pid: fighter?.id,
      pen: "fighting",
      dur: 5,
    });
  }
  if (plan.injuryAt != null) {
    const hurt = pick(input.skaters[plan.injurySide], (p) => 1, rng);
    drafts.push({
      t: plan.injuryAt,
      ...at(plan.injuryAt),
      k: "injury",
      side: plan.injurySide,
      pid: hurt?.id,
    });
  }

  drafts.sort((a, b) => a.t - b.t);
  const active: { side: Side; end: number }[] = [];
  let homeScore = 0;
  let awayScore = 0;
  const events: TapeEvent[] = [
    { p: 1, pt: "REG", tr: "20:00", k: "period-start" },
  ];
  let period = 1;
  for (const draft of drafts) {
    const { t, ...event } = draft;
    if (event.pt === "REG") {
      const next = event.p;
      while (period < next) {
        events.push({ p: period, pt: "REG", tr: "0:00", k: "period-end" });
        period += 1;
        events.push({ p: period, pt: "REG", tr: "20:00", k: "period-start" });
      }
    }
    if (event.pt === "OT" && period < 4) {
      events.push({ p: 3, pt: "REG", tr: "0:00", k: "period-end" });
      events.push({ p: 4, pt: "OT", tr: "5:00", k: "period-start" });
      period = 4;
    }
    for (let i = active.length - 1; i >= 0; i--) if (active[i]!.end <= t) active.splice(i, 1);
    const awayDown = active.filter((p) => p.side === "away").length;
    const homeDown = active.filter((p) => p.side === "home").length;
    const awaySk = clamp(5 - awayDown, 3, 5);
    const homeSk = clamp(5 - homeDown, 3, 5);
    const empty = event.k === "goal" && event.en;
    event.sit = sitOf(awaySk, homeSk, 1, empty && event.side === "home" ? 0 : 1);
    if (empty && event.side === "away") event.sit = sitOf(awaySk, homeSk, 0, 1);
    if (event.k === "goal" && event.pt !== "SO") {
      if (event.side === "home") homeScore += 1;
      if (event.side === "away") awayScore += 1;
      if (event.pen === "power-play") {
        const idx = active.findIndex((p) => p.side === other(event.side!));
        if (idx >= 0) active.splice(idx, 1);
      }
    }
    if (event.k === "penalty") active.push({ side: event.side!, end: t + (event.dur ?? 2) * 60 });
    if (event.pt !== "SO") {
      event.hs = homeScore;
      event.as = awayScore;
    }
    if (
      event.pt === "REG" &&
      shouldPull(event.p, REG - t, homeScore, awayScore) &&
      !events.some((item) => item.k === "goalie-pull" && item.side === "home")
    ) {
      events.push({ ...at(t), k: "goalie-pull", side: "home", hs: homeScore, as: awayScore });
    }
    if (
      event.pt === "REG" &&
      shouldPull(event.p, REG - t, awayScore, homeScore) &&
      !events.some((item) => item.k === "goalie-pull" && item.side === "away")
    ) {
      events.push({ ...at(t), k: "goalie-pull", side: "away", hs: homeScore, as: awayScore });
    }
    events.push(event);
  }
  if (period < 4 && counts.outcome === "REG") {
    while (period < 3) {
      events.push({ p: period, pt: "REG", tr: "0:00", k: "period-end" });
      period += 1;
      events.push({ p: period, pt: "REG", tr: "20:00", k: "period-start" });
    }
    events.push({ p: 3, pt: "REG", tr: "0:00", k: "period-end" });
  }
  events.push({
    p: counts.outcome === "SO" ? 5 : counts.outcome === "OT" ? 4 : 3,
    pt: counts.outcome === "SO" ? "SO" : counts.outcome === "OT" ? "OT" : "REG",
    tr: "0:00",
    k: "game-end",
    hs: counts.scoreboard.home,
    as: counts.scoreboard.away,
  });
  return events;
};
