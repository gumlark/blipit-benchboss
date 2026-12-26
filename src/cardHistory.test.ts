import { expect, it } from "vitest";
import {
  createSeason,
  makeLeague,
  newStats,
  rates,
  type Box,
  type Season,
  type Stats,
  type Team,
} from "@blipit/league";
import { cardFact, cardHistory, periodKey, summarize } from "./cardHistory";
import type { RecordGame } from "./store";

// Two frozen years with the same athlete in a new club and slot. The
// original team in the library can change independently of both snapshots.
function archive() {
  const teams = makeLeague("card-archive", 8, "Mix", 80);
  const season = (year: number) => {
    const s = createSeason({
      teams,
      id: "year-" + year,
      name: "Northern",
      seed: "card-" + year,
      days: 14,
      qualifiers: 4,
      managed: -1,
    });
    s.year = year;
    s.franchise = "northern";
    s.games = [];
    return s;
  };
  const first = season(1),
    second = season(2);
  const [away, home] = second.teams;
  [away.players[0], home.players[3]] = [home.players[3], away.players[0]];
  return { first, second, teams, id: first.teams[0].players[0].id };
}
function record(
  teams: Team[],
  id: string,
  seasonId = "",
  lines: Record<number, Partial<Stats>> = {},
): RecordGame {
  const box: Box = {
    id,
    seed: id,
    teams: [teams[0].id, teams[1].id],
    score: [3, 2],
    periods: [
      [1, 1],
      [1, 1],
      [1, 0],
    ],
    shots: [31, 26],
    stats: Array.from({ length: 40 }, (_, i) => ({ ...newStats(), ...lines[i] })),
    period: 3,
    shootout: [0, 0],
    goals: [],
    forfeit: -1,
  };
  return { teams: [teams[0], teams[1]], box, seasonId };
}
function fixture(s: Season, day: number, lines: Record<number, Partial<Stats>>, series?: string) {
  const id = s.id + "-" + day;
  const entry = record(s.teams, id, s.id, lines);
  s.games.push({ id, day, seed: id, home: 1, away: 0, series, box: entry.box });
  return entry;
}

it("uses the frozen roster for each year and follows transfers by ID across venues and slots", () => {
  const { first, second, teams, id } = archive();
  const opening = fixture(first, 1, { 0: { toi: 177, goals: 1, assists: 1 } });
  const later = fixture(second, 1, { 0: { toi: 120, goals: 3 }, 23: { toi: 66, assists: 1 } });
  teams[0].players[0].name = "Changed profile";
  teams[0].players[0].id = "replacement";
  const history = cardHistory(id, [first, second], [later, opening]);
  expect(history.rows.map((r) => r.key)).toEqual([
    periodKey(second, false),
    periodKey(first, false),
    "career",
  ]);
  expect(history.all.map((g) => g.side)).toEqual([1, 0]);
  expect(history.all[1].teams[0].players[0].name).not.toBe("Changed profile");
  expect(history.rows.at(-1)?.games.map((g) => g.box.id)).toEqual([later.box.id, opening.box.id]);
  expect(summarize(history.all)).toMatchObject({ goals: 1, assists: 2, toi: 243 });
  expect(cardFact(history.all, false)).toBe(
    "1 goal and 1 assist against the " + first.teams[1].name + " on day 1.",
  );
  for (const [team, box] of [
    [first.teams[0], opening.box],
    [second.teams[1], later.box],
  ] as const) {
    const club = cardHistory(id, [first, second], [later, opening], team.id);
    expect(club.all.map((g) => g.box.id)).toEqual([box.id]);
  }
});

it("separates playoff, regular, exhibition and removed-league records, counting duplicate boxes once", () => {
  const { first, id } = archive();
  const opener = fixture(first, 1, {
    0: { toi: 100.2, goals: 1, pp: 1, plus: -1, fo: 4, draws: 9, shifts: 4 },
  });
  const second = fixture(first, 2, {
    0: { toi: 100.4, assists: 2, plus: 3, fo: 6, draws: 7, hits: 2, blocks: 3, shifts: 3 },
  });
  const playoff = fixture(first, 15, { 0: { toi: 200.6, goals: 1, sh: 1, shots: 3 } }, "final");
  first.champion = first.teams[0].id;
  const friendly = record(first.teams, "friendly", "", { 0: { toi: 50, assists: 1 } });
  const older = record(first.teams, "earlier", "deleted", { 0: { toi: 60, goals: 2 } });
  const records = [friendly, older, playoff, second, opener, opener];
  const { all, league, rows } = cardHistory(id, [first], records);
  expect(all).toHaveLength(5);
  expect(league.map((g) => g.box.id)).toEqual(
    [older, playoff, second, opener].map((r) => r.box.id),
  );
  const pick = (key: string) => rows.find((r) => r.key === key)!;
  expect(pick("career").games.map((g) => g.day)).toEqual([2, 1]);
  expect(summarize(pick("career").games)).toMatchObject({
    goals: 1,
    assists: 2,
    pp: 1,
    sh: 0,
    plus: 2,
    fo: 10,
    draws: 16,
    hits: 2,
    blocks: 3,
    shifts: 7,
    toi: 200.6,
  });
  expect(pick("playoffs").games).toEqual(pick(periodKey(first, true)).games);
  expect(pick(periodKey(first, true)).note).toContain("Champions");
  expect(summarize(pick("playoffs").games)).toMatchObject({ goals: 1, sh: 1, shots: 3 });
  expect(pick("older").note).toBe("Phase unknown");
  expect(pick("older").games[0].playoff).toBeUndefined();
  expect(pick("exhibition").games.map((g) => g.box.id)).toEqual(["friendly"]);
  const removed = cardHistory(id, [], records);
  expect(removed.rows.map((r) => r.key)).toEqual(["older", "exhibition"]);
  expect(removed.league).toHaveLength(4);
});

it("weights goalie rates by shots faced and ice time, including short relief and scoring", () => {
  const { first } = archive(),
    goalie = first.teams[0].players[18];
  fixture(first, 1, { 18: { toi: 3600, saves: 30, against: 30, shutouts: 1, assists: 1 } });
  fixture(first, 2, { 18: { toi: 1200, saves: 6, against: 8, shots: 1 } });
  fixture(first, 3, { 18: { toi: 0 }, 19: { toi: 3600, saves: 20, against: 22 } });
  const { all } = cardHistory(goalie.id, [first], []);
  expect(all).toHaveLength(2);
  const total = summarize(all);
  expect(total).toMatchObject({
    toi: 4800,
    saves: 36,
    against: 38,
    assists: 1,
    shots: 1,
    shutouts: 1,
  });
  expect(rates(total)).toEqual({ sv: 36 / 38, gaa: 1.5 });
  expect(cardFact(all, true)).toBe(
    "30 saves on 30 shots against the " + first.teams[1].name + " on day 1.",
  );
});

it("excludes scratched and zero-ice players from appearances, retains a genuine scoreless appearance", () => {
  const { first, id } = archive();
  const t = first.teams[0];
  t.players.push({ ...t.players[0], id: "scratch" });
  const played = fixture(first, 1, { 0: { toi: 99.8 }, 20: { toi: 180, goals: 3 } });
  fixture(first, 2, { 0: { toi: 0 }, 20: { toi: 360, goals: 2 } });
  const scratch = cardHistory("scratch", [first], [played]);
  expect(scratch.rows[0].note).toContain("Scratch");
  expect(scratch.all).toEqual([]);
  expect(cardFact(scratch.all, false)).toBeUndefined();
  const active = cardHistory(id, [first], [played]);
  expect(active.all).toHaveLength(1);
  expect(cardFact(active.all, false)).toContain("1:40");
  expect(cardHistory("absent", [first], [played])).toEqual({ all: [], rows: [], league: [] });
});
