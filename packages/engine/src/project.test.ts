import { describe, expect, it } from "vitest";
import { narrate, projectCounts } from "./project";
import { draw } from "./random";
import type { LeagueRates, Rates, SkaterCard } from "./types";

const league: LeagueRates = {
  gf: 3.1774,
  sf: 27.4767,
  pen: 3.5698,
  hits: 21.8816,
  miss: 14.2613,
  blocked: 14.9691,
  ppg: 0.5878,
  shg: 0.0681,
  faceoffs: 57.076,
  homeEdge: 0.0517,
  otOfExtra: 0.6569,
  otShare: 0.15,
};

const club = (gf: number, ga: number): Rates => ({
  gf,
  ga,
  sf: 27.5,
  sa: 27.5,
  miss: 14.3,
  blocked: 15,
  hits: 22,
  pen: 3.57,
  pim: 8.08,
  fo: 0.5,
  ppg: 0.59,
  shg: 0.07,
});

const skaters = (seed: number): SkaterCard[] =>
  ["C", "L", "R", "C", "L", "R", "C", "L", "R", "C", "L", "R", "D", "D", "D", "D", "D", "D"].map(
    (pos, index) => ({
      id: seed * 100 + index,
      last: `Skater${index}`,
      pos,
      g: pos === "D" ? 4 : 18 - index,
      a: 22 - index,
      sog: 90 - index * 3,
      pim: 10 + index,
      fo: pos === "C" ? 0.52 : 0,
    }),
  );

describe("draw", () => {
  it("repeats a key and ignores a new one", () => {
    expect(draw(7, ["goal", 3])).toBe(draw(7, ["goal", 3]));
    expect(draw(7, ["goal", 3])).not.toBe(draw(7, ["goal", 4]));
  });
});

describe("projectCounts", () => {
  it("is deterministic and never scores more goals than shots", () => {
    const input = { seed: 42, home: club(3.18, 3.18), away: club(3.18, 3.18), league };
    const first = projectCounts(input);
    const second = projectCounts(input);
    expect(second).toEqual(first);
    expect(first.goals.home).toBeLessThanOrEqual(first.shots.home);
    expect(first.goals.away).toBeLessThanOrEqual(first.shots.away);
    expect(first.scoreboard.home).not.toBe(first.scoreboard.away);
  });

  it("lands near the 2026-27 league averages", () => {
    let goals = 0;
    let shots = 0;
    let pens = 0;
    let games = 0;
    for (let seed = 1; seed <= 240; seed++) {
      const counts = projectCounts({ seed, home: club(3.1774, 3.1774), away: club(3.1774, 3.1774), league });
      goals += counts.goals.home + counts.goals.away;
      shots += counts.shots.home + counts.shots.away;
      pens += counts.pens.home + counts.pens.away;
      games += 1;
    }
    const perTeam = games * 2;
    expect(goals / perTeam).toBeGreaterThan(2.7);
    expect(goals / perTeam).toBeLessThan(3.7);
    expect(shots / perTeam).toBeGreaterThan(23);
    expect(shots / perTeam).toBeLessThan(33);
    expect(pens / perTeam).toBeGreaterThan(2.6);
    expect(pens / perTeam).toBeLessThan(4.6);
  });

  it("lets a real contender beat a real cellar club", () => {
    let wins = 0;
    const trials = 160;
    for (let seed = 1; seed <= trials; seed++) {
      const counts = projectCounts({
        seed,
        home: club(3.7, 2.55),
        away: club(2.45, 3.65),
        league,
      });
      if (counts.scoreboard.home > counts.scoreboard.away) wins += 1;
    }
    expect(wins / trials).toBeGreaterThan(0.68);
  });
});

describe("narrate", () => {
  it("uses the projected score and the dressed skaters", () => {
    const input = { seed: 9, home: club(3.4, 2.8), away: club(2.9, 3.2), league };
    const counts = projectCounts(input);
    const events = narrate({
      ...input,
      counts,
      skaters: { home: skaters(1), away: skaters(2) },
      goalies: { home: 900, away: 901 },
    });
    const goals = events.filter((event) => event.k === "goal" && event.pt !== "SO");
    expect(goals.length).toBe(
      counts.goals.home + counts.goals.away + (counts.outcome === "OT" ? 1 : 0),
    );
    const end = events.find((event) => event.k === "game-end");
    expect(end?.hs).toBe(counts.scoreboard.home);
    expect(end?.as).toBe(counts.scoreboard.away);
    expect(events.some((event) => event.k === "period-start")).toBe(true);
    expect(events.filter((event) => event.k === "line-change")).toHaveLength(6);
    for (const goal of goals) {
      expect(goal.pid).toBeGreaterThan(0);
      expect(String(goal.pid).startsWith(goal.side === "home" ? "1" : "2")).toBe(true);
    }
  });
});
