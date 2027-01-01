// Integration checks. The dependency from this suite to the engine and UI is test-only.
import "fake-indexeddb/auto";
import { beforeAll, expect, it } from "vitest";
import { box, simulate, start, step } from "@blipit/engine";
import {
  createSeason,
  fill,
  finalize,
  finalsMvp,
  lock,
  makeLeague,
  newStats,
  nextStarter,
  pending,
  seasonTotals,
  standings,
  swap,
  validate,
  type Fixture,
  type Season,
  type Stats,
} from "./index";
import { activeLock } from "../../../src/seasons/shared";
import { cardHistory, summarize } from "../../../src/cardHistory";
import { careers } from "../../../src/Records";
import { openStore, remember, type RecordGame } from "../../../src/store";

function open(teams = makeLeague("continuity", 8, "Mix")) {
  return createSeason({
    teams,
    id: "y1",
    name: "Northern Lights",
    days: 14,
    qualifiers: 4,
    managed: 3,
    seed: "ice-year",
    conferences: ["Pacific", "Atlantic"],
    divisions: ["Alpine", "Prairie", "Lakes", "Bay"],
  });
}

function game(s: Season, f: Fixture) {
  const team = (i: number) => ({ ...s.teams[i], starter: nextStarter(s, i) });
  // Short clocks keep the real regular-season, shootout and playoff paths cheap in CI.
  return start(team(f.away), team(f.home), f.seed, {
    id: f.id,
    playoff: !!f.series,
    periodSeconds: 30,
    otSeconds: 20,
  });
}

const records: RecordGame[] = [];
let past: Season;
beforeAll(() => {
  let s = open();
  while (!s.champion) {
    const f = pending(s)[0];
    if (!f || s.day > 22) throw Error("The postseason did not terminate");
    const g = simulate(game(s, f)),
      result = box(g);
    const entry = { teams: g.teams, seasonId: s.id, box: result };
    records.unshift(entry);
    const next = finalize(s, result);
    expect(f.box).toBeUndefined();
    // A stale replay must not flip a winner or advance to another playoff day.
    expect(finalize(next, { ...result, score: [...result.score].reverse() })).toBe(next);
    expect(remember(records, structuredClone(entry))).toBe(records);
    s = next;
  }
  past = s;
}, 30000);

it("reconciles every frozen regular, playoff and finals line to engine boxes, including zero-ice reserves", () => {
  const final = past.series.at(-1)!;
  expect(past.series).toHaveLength(3);
  expect(past.champion).toBe(past.teams[final.winner!].id);
  expect(finalsMvp(past)?.team).toBe(final.winner);
  expect(records).toHaveLength(past.games.length);
  expect(records.some((r) => r.box.shootout.some(Boolean))).toBe(true);
  expect(past.games.filter((f) => f.series).every((f) => !f.box!.shootout.some(Boolean))).toBe(
    true,
  );
  for (const phase of ["regular", "playoffs", "final"] as const) {
    const slate = past.games.filter((f) =>
      phase === "regular" ? !f.series : phase === "playoffs" ? !!f.series : f.series === final.id,
    );
    if (phase === "regular") expect(slate).toHaveLength(56);
    const totals = seasonTotals(past, phase);
    expect(totals).toHaveLength(160);
    const keys = Object.keys(newStats()) as (keyof Stats)[];
    for (const row of totals) {
      const appearances: Stats[] = [];
      for (const f of slate) {
        const entry = records.find((r) => r.box.id === f.id)!;
        for (const side of [0, 1]) {
          const slot = entry.teams[side].players.findIndex((p) => p.id === row.player.id);
          if (slot < 0 || slot >= 20) continue;
          const stats = entry.box.stats[20 * side + slot];
          if (stats.toi > 0) appearances.push(stats);
        }
      }
      const expected = newStats();
      for (const line of appearances) for (const key of keys) expected[key] += line[key];
      expected.toi = Math.round(expected.toi * 5) / 5;
      expect(row.stats).toEqual(expected);
      expect(row.gp).toBe(appearances.length);
      expect(row.points).toBe(expected.goals + expected.assists);
    }
    expect(totals.reduce((n, r) => n + r.stats.goals, 0)).toBe(
      slate.reduce((n, f) => n + f.box!.goals.length, 0),
    );
    expect(totals.reduce((n, r) => n + r.stats.shots, 0)).toBe(
      slate.reduce((n, f) => n + f.box!.shots[0] + f.box!.shots[1], 0),
    );
  }
});

it("locks drafted ratings across changes of slot, retains custom players on fill, and reserves the club only while active", () => {
  const saved = makeLeague("custom", 8);
  const edited = swap(saved[0], 0, 3);
  const short = { ...edited, players: edited.players.slice(0, 19) };
  short.players[0].name = "River Winter";
  const candidate = fill(short);
  expect(validate(candidate)).toEqual([]);
  expect(candidate.players).toHaveLength(23);
  expect(candidate.players.slice(0, 19)).toEqual(short.players);
  expect(candidate.players[19].position).toBe("G");
  const current = lock(candidate, short);
  expect(current.players.every((p) => p.locked)).toBe(true);
  const illegal = structuredClone(current);
  illegal.players[0].passing--;
  expect(() => lock(illegal, saved[0])).toThrow(/locked/);
  saved[0] = current;
  const s = open(saved);
  expect(activeLock([s], saved[0])).toBe(s);
  expect(activeLock([past], past.teams[0])).toBeUndefined();
  const conflict = { ...open(past.teams), id: "other", franchise: "other", name: "Rival Cup" };
  expect(activeLock([past, conflict], past.teams[0])).toBe(conflict);
});

it("restores the continuation after an abandoned second year while keeping its played game out of year one", async () => {
  const frozen = JSON.stringify(past);
  const clubs = structuredClone(past.teams);
  for (const [i, t] of clubs.entries()) {
    const shifted = swap(t, 0, 3);
    shifted.players[0].name = "River Winter";
    shifted.units.pp.reverse();
    clubs[i] = lock(shifted, t);
  }
  const sequel = (id: string) =>
    createSeason({ ...past, id, teams: clubs, seed: past.seed + "-2", year: past.year + 1 });
  const second = sequel("y2");
  expect(second.franchise).toBe(past.franchise);
  expect(second.managed).toBe(past.managed);
  expect(second.divisions).toEqual(past.divisions);
  expect(second.teams.map((t) => t.id)).toEqual(past.teams.map((t) => t.id));
  expect(second.games.map((f) => f.home)).not.toEqual(past.games.slice(0, 56).map((f) => f.home));
  expect(activeLock([past, second], clubs[0])).toBe(second);
  const [f, unplayed] = pending(second);
  const g = game(second, f);
  for (let i = 0; i < 60; i++) step(g);
  const result = box(simulate(structuredClone(g)));
  const entry = { teams: g.teams, box: result, seasonId: second.id };
  const partial = finalize(second, result);
  const player = g.teams[0].players[0].id;
  const db = await openStore("icecontinuity");
  try {
    await db.put("season:y1", past);
    await db.put("season:y2", partial);
    await db.put("record:" + result.id, entry);
    await db.put("slot:" + unplayed.id, {
      game: game(partial, unplayed),
      label: "In progress",
      time: 17,
      seasonId: partial.id,
    });
    await db.put("slot:" + unplayed.id);
    await db.put("season:y2");
  } finally {
    await db.db.close();
  }
  const reopened = await openStore("icecontinuity");
  try {
    const { seasons, slots, history } = reopened.data;
    expect(reopened.error).toBe("");
    expect(slots).toEqual([]);
    expect(history.filter((r) => r.seasonId === second.id)).toEqual([entry]);
    // Only the first season snapshot was durable. Startup must rebuild
    // every missing regular and playoff box, with no double-counting.
    const restored = history.filter((r) => r.seasonId === past.id);
    expect(restored.map((r) => r.box.id)).toEqual(records.map((r) => r.box.id));
    for (const [i, r] of restored.entries()) {
      expect(r.box).toEqual(records[i].box);
      expect(r.teams.map((t) => t.id)).toEqual(records[i].box.teams);
    }
    expect(seasons).toEqual([past]);
    expect(activeLock(seasons, clubs[0])).toBeUndefined();
    const replacement = sequel("y2-restart");
    expect(replacement.year).toBe(2);
    expect(replacement.games.every((f) => !f.box && f.id.startsWith("y2-restart-"))).toBe(true);
    expect(finalize(replacement, result)).toBe(replacement);
    const all = history;
    const data = cardHistory(player, [...seasons, replacement], all);
    expect(data.rows.find((r) => r.key === "older")?.games.map((g) => g.box.id)).toEqual([
      result.id,
    ]);
    expect(
      data.rows.find((r) => r.key === "career")?.games.every((g) => g.season?.year === 1),
    ).toBe(true);
    const career = careers([...all, entry]).find((row) => row.p.id === player)!;
    expect(summarize(data.all)).toEqual(career.v);
    expect(data.all.length).toEqual(career.games);
    expect(career.p.name).toBe("River Winter");
    expect(JSON.stringify(past)).toBe(frozen);
  } finally {
    await reopened.db.remove();
  }
}, 15000);
it("applies each standings tiebreaker ahead of later criteria and keeps a seeded draw independent of fixture order", () => {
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
          ...past.games[i].box!,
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
