import { describe, expect, it } from "vitest";
import {
  createSeason,
  finalize,
  standings,
  seeds,
  pending,
  seasonTotals,
  type Season,
  type Fixture,
  nextStarter,
} from "./season";
import { makeLeague } from "./roster";
import { rates, newStats } from "./stats";
import type { Box } from "./types";

function build(days: Season["days"] = 14, qualifiers: Season["qualifiers"] = days === 60 ? 8 : 4) {
  return createSeason({
    id: "winter",
    seed: "replay",
    days,
    qualifiers,
    managed: -1,
    name: "Winter",
    teams: makeLeague("clubs", days === 60 ? 16 : 8),
  });
}

function testBox(s: Season, f: Fixture): Box {
  const stats = Array.from({ length: 40 }, newStats);
  stats[0].toi = 1200;
  stats[0].goals = 2;
  stats[20].toi = 1400;
  stats[20].goals = 1;
  return {
    id: f.id,
    seed: f.seed,
    teams: [s.teams[f.away].id, s.teams[f.home].id],
    period: 3,
    periods: [
      [1, 1],
      [0, 0],
      [1, 0],
    ],
    goals: [],
    shootout: [0, 0],
    shots: [32, 32],
    score: [2, 1],
    stats,
    forfeit: -1,
  };
}

describe("competition rules", () => {
  it.each([14, 28, 42, 60] as const)("balances every game and day across %i rounds", (days) => {
    const s = build(days);
    expect(s.games).toEqual(build(days).games);
    expect(new Set(s.games.map((f) => f.id)).size).toBe((days * s.teams.length) / 2);
    for (let day = 1; day <= days; day++)
      expect(
        new Set(s.games.filter((g) => g.day === day).flatMap((g) => [g.away, g.home])).size,
      ).toBe(s.teams.length);
    for (let i = 0; i < s.teams.length; i++) {
      const home = s.games.filter((g) => g.home === i);
      expect(home).toHaveLength(days / 2);
      for (let j = 0; j < s.teams.length; j++) {
        const count =
          days < 60
            ? days / 14
            : Math.floor(i / 4) === Math.floor(j / 4)
              ? 6
              : Math.floor(i / 8) === Math.floor(j / 8)
                ? 3
                : 0;
        expect(home.filter((g) => g.away === j)).toHaveLength(i === j ? 0 : count);
      }
    }
  });
  it("freezes identity, validates the matchup and finalizes an overtime result once", () => {
    const s = build(),
      f = s.games[0],
      box = testBox(s, f);
    expect(() => finalize(s, { ...box, seed: "other" })).toThrow(/match/);
    expect(() => finalize(s, testBox(s, s.games.at(-1)!))).toThrow(/match/);
    box.period = 4;
    box.stats[18].against = 36;
    box.stats[18].toi = 3700;
    box.stats[18].saves = 35;
    const next = finalize(s, box);
    expect(finalize(next, box)).toBe(next);
    expect(s.games[0].box).toBeUndefined();
    box.stats[0].goals = 50;
    expect(seasonTotals(next).find((r) => r.team === f.away && r.slot === 0)?.points).toBe(2);
    const rows = standings(next);
    expect(rows[0]).toMatchObject({ team: f.away, points: 2, rw: 0, row: 1 });
    expect(rows[1]).toMatchObject({ team: f.home, points: 1, otl: 1 });
    expect(
      standings(finalize(s, { ...box, forfeit: 1 })).find((r) => r.team === f.home)?.points,
    ).toBe(0);
    expect(standings(finalize(s, { ...box, shootout: [3, 2] }))[0].row).toBe(0);
    expect(rates(box.stats[18])).toEqual({ sv: 35 / 36, gaa: 3600 / 3700 });
    expect(nextStarter({ ...next, day: 2 }, f.away)).toBe(19);
    expect(nextStarter({ ...next, day: 3 }, f.away)).toBe(18);
  });
  it("awards home ice to the higher remaining seed after a semifinal upset", () => {
    let s = build();
    while (!s.series.length) s = finalize(s, testBox(s, pending(s)[0]));
    const [, second, , fourth] = seeds(s)[0];
    while (s.series.length === 2) {
      const f = pending(s)[0],
        result = testBox(s, f);
      if ([second, fourth].includes(f.home)) result.score = [1, 2];
      s = finalize(s, result);
    }
    expect(s.series.at(-1)).toMatchObject({ high: second, low: fourth });
    expect(pending(s)[0].home).toEqual(second);
  });
  it("keeps both division winners ahead of wildcards", () => {
    const s = build(60);
    const rows = standings(s).sort((a, b) => a.team - b.team);
    expect(seeds(s, rows)).toEqual([
      [0, 4, 1, 2],
      [8, 12, 9, 10],
    ]);
  });
  it.each([2, 4, 8] as const)(
    "plays to a champion with %i qualifiers, preserving regular standings",
    (qualifiers) => {
      let s = build(qualifiers === 8 ? 60 : 14, qualifiers);
      while (!s.series.length) {
        const f = pending(s)[0];
        s = finalize(s, testBox(s, f));
      }
      const before = standings(s);
      while (!s.champion) {
        const f = pending(s)[0];
        const series = s.series.find((item) => item.id === f.series)!;
        const box = testBox(s, f);
        // Lower seed forces a deciding game, then loses.
        const n = series.wins[0] + series.wins[1] + 1;
        const highWins = n % 2 === 1;
        if ((f.home === series.high) === highWins) box.score = [1, 2];
        s = finalize(s, box);
        if (s.day > 80) throw Error("Unfinished series");
      }
      expect(s.series).toHaveLength(qualifiers - 1);
      expect(s.series.at(-1)?.best).toBe(qualifiers === 2 ? 3 : qualifiers === 4 ? 5 : 7);
      for (const series of s.series) {
        const games = s.games.filter((g) => g.series === series.id);
        expect(games).toHaveLength(series.best);
        expect(games.flatMap((g, i) => (g.home === series.high ? [i + 1] : []))).toEqual(
          series.best === 7 ? [1, 2, 6, 7] : series.best === 5 ? [1, 2, 5] : [1, 3],
        );
      }
      expect(standings(s)).toEqual(before);
      expect(seasonTotals(s, "regular").reduce((sum, r) => sum + r.gp, 0)).toBe(
        s.days * s.teams.length,
      );
    },
  );
});

it("applies each standings tiebreaker ahead of later criteria and keeps a seeded draw independent of fixture order", () => {
  const past = { ...build(), seed: "ice-year" };
  // Construct two controlled records against different opponents. Cases list goals for, against,
  // and, for extra time, OT or SO. The stronger tiebreak must beat the larger goals-for total.
  type Line = [number, number, ("OT" | "SO")?];
  function pair(a: Line[], b: Line[], seed = past.seed) {
    const games = [a, b].flatMap((lines, team) =>
      lines.map(([gf, ga, extra], i) => ({
        ...past.games[i],
        away: team,
        home: team + 2,
        box: {
          ...testBox(past, past.games[i]),
          score: [gf, ga],
          period: extra ? 4 : 3,
          shootout: extra
            ? [Number(extra === "SO" && gf > ga), Number(extra === "SO" && gf < ga)]
            : [0, 0],
        },
      })),
    );
    const rank = () =>
      standings({ ...past, games, seed })
        .filter((r) => r.team < 2)
        .map((r) => r.team);
    const result = rank();
    games.reverse();
    expect(rank()).toEqual(result);
    return result;
  }
  const cases: [Line[], Line[]][] = [
    [
      [[1, 0]],
      [
        [8, 0],
        [0, 1],
      ],
    ], // fewer games
    [[[1, 0]], [[8, 7, "OT"]]], // regulation wins
    [[[1, 0, "OT"]], [[8, 7, "SO"]]], // non-shootout wins
    [
      [
        [1, 0, "SO"],
        [0, 9],
      ],
      [
        [7, 8, "OT"],
        [7, 8, "SO"],
      ],
    ], // all wins
    [[[4, 0]], [[8, 7]]], // differential
    [[[4, 3]], [[3, 2]]], // goals for
  ];
  for (const [a, b] of cases) {
    expect(pair(a, b)).toEqual([0, 1]);
    expect(pair(b, a)).toEqual([1, 0]);
  }
  const first = pair([[2, 1]], [[2, 1]]);
  expect(pair([[2, 1]], [[2, 1]])).toEqual(first);
  expect(first).toEqual([0, 1]);
  expect(pair([[2, 1]], [[2, 1]], "cold-year")).toEqual([1, 0]);
});
