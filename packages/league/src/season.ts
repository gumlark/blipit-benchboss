import { fnv1a } from "@blipit/sports-core/hash";
import type { Team, Box, Player, Stats } from "./types";
import { lock, validate } from "./roster";
import { sumStats } from "./stats";

export interface Fixture {
  id: string;
  day: number;
  away: number;
  home: number;
  seed: string;
  series?: string;
  box?: Box;
}
export interface Series {
  id: string;
  round: number;
  title: string;
  high: number;
  low: number;
  wins: [number, number];
  best: 3 | 5 | 7;
  winner?: number;
}
export interface Season {
  version: 1;
  id: string;
  name: string;
  seed: string;
  year: number;
  franchise: string;
  teams: Team[];
  managed: number;
  days: 14 | 28 | 42 | 60;
  qualifiers: 2 | 4 | 8;
  conferences: string[];
  divisions: string[];
  games: Fixture[];
  day: number;
  series: Series[];
  champion?: string;
}
export interface Standing {
  team: number;
  played: number;
  w: number;
  l: number;
  otl: number;
  rw: number;
  row: number;
  points: number;
  gf: number;
  ga: number;
  diff: number;
}
type Pair = [number, number];
export const defaultConferences = ["East", "West"];
export const defaultDivisions = ["North", "South", "North", "South"];
const draw = (seed: string, key: string) => parseInt(fnv1a(seed + "|" + key + "|" + seed), 16);
export const shuffle = <T>(array: readonly T[], seed: string): T[] =>
  array
    .map((entry, i) => ({ entry, rank: draw(seed, "order" + i) }))
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.entry);
export const inGame = (fixture: Fixture, team: number) =>
  team === fixture.away || team === fixture.home;
export const winner = (fixture: Fixture) =>
  !fixture.box ? -1 : fixture.box.score[0] > fixture.box.score[1] ? fixture.away : fixture.home;
export const pending = (s: Season) => s.games.filter((f) => !f.box && f.day === s.day);
export const seasonTeam = (s: Season, id: string) => s.teams.findIndex((t) => t.id === id);

// Adapted from Legends packages/league/src/seasons/generateSchedule.ts.
// The circle rotates around one fixed team. Mirrored legs reverse every venue.
function circle(teams: number[]): Pair[][] {
  const [fixed, ...rotating] = teams;
  return Array.from({ length: teams.length - 1 }, (_, round) => {
    const order = [fixed, ...rotating];
    const pairs = Array.from({ length: teams.length / 2 }, (_, i): Pair => {
      const a = order[i],
        b = order[order.length - i - 1];
      return (i + round) % 2 ? [a, b] : [b, a];
    });
    rotating.unshift(rotating.pop()!);
    return pairs;
  });
}

// Six passes per conference, ten days each. Divisional teams meet twice
// per pass. Cross-division opponents meet once. No interconference game.
function rounds(seed: string, size: number, days: number) {
  const indices = Array.from({ length: size }, (_, i) => i);
  const groups =
    size === 8
      ? [circle(shuffle(indices, seed))]
      : [0, 8].map((offset) => {
          const eight = indices.slice(offset, offset + 8);
          const a = shuffle(eight.slice(0, 4), seed + "a" + offset),
            b = shuffle(eight.slice(4), seed + "b" + offset);
          const internal = circle(a).map((pairs, i) => [...pairs, ...circle(b)[i]]);
          const cross = a.map((_, i) => a.map((team, j): Pair => [team, b[(j + i) % 4]]));
          return [...internal, ...cross, ...internal.map((r) => r.map(([x, y]): Pair => [y, x]))];
        });
  const span = groups[0].length;
  const result: Pair[][] = [];
  for (let pass = 0; pass < days / span; pass++) {
    const order = groups.map((group, i) => shuffle(group, seed + "leg" + pass + "group" + i));
    for (let i = 0; i < span; i++)
      result.push(
        order.flatMap((group) => group[i].map(([x, y]): Pair => (pass % 2 ? [y, x] : [x, y]))),
      );
  }
  return result;
}

type Options = Pick<Season, "id" | "seed" | "days" | "name" | "teams" | "qualifiers" | "managed"> &
  Partial<Pick<Season, "franchise" | "year" | "divisions" | "conferences">>;
export function createSeason(options: Options): Season {
  const { id, seed, days, name, teams, managed, qualifiers } = options;
  if (!id || !seed.trim() || !name.trim()) throw Error("Provide a league name and seed.");
  if (!(
    (teams.length === 8 && [14, 28, 42].includes(days) && [2, 4].includes(qualifiers)) ||
    (teams.length === 16 && days === 60 && qualifiers === 8)
  ))
    throw Error("Choose a supported season size.");
  if (
    new Set(teams.map((t) => t.id)).size !== teams.length ||
    new Set(teams.map((t) => t.name.toLowerCase().trim())).size !== teams.length
  )
    throw Error("Choose distinct clubs.");
  if (!Number.isInteger(managed) || managed < -1 || managed >= teams.length)
    throw Error("Choose a club to manage or watch.");
  for (const t of teams) {
    const errors = validate(t);
    if (errors.length) throw Error(t.name + " · " + errors.join(" "));
  }
  const frozen = structuredClone(teams.map((t) => lock(t)));
  const games = rounds(seed, teams.length, days).flatMap((r, index) =>
    r.map(([away, home], slot) => {
      const code = "R" + (index + 1) + "-" + slot;
      return { id: id + "-" + code, seed: fnv1a(seed + "|" + code), day: index + 1, away, home };
    }),
  );
  return {
    version: 1,
    id,
    name: name.trim(),
    seed,
    teams: frozen,
    managed,
    days,
    qualifiers,
    year: options.year ?? 1,
    franchise: options.franchise ?? id,
    conferences: [...(options.conferences ?? defaultConferences)],
    divisions: [...(options.divisions ?? defaultDivisions)],
    day: 1,
    series: [],
    games,
  };
}

export function standings(season: Season) {
  const rows: Standing[] = season.teams.map((_, team) => ({
    team,
    played: 0,
    w: 0,
    l: 0,
    otl: 0,
    rw: 0,
    row: 0,
    points: 0,
    gf: 0,
    ga: 0,
    diff: 0,
  }));
  for (const game of season.games) {
    const { box } = game;
    if (!box || game.series) continue;
    for (const side of [0, 1]) {
      const row = rows[side ? game.home : game.away];
      row.played++;
      row.gf += box.score[side];
      row.ga += box.score[1 - side];
      row.diff = row.gf - row.ga;
      if (box.score[side] > box.score[1 - side]) {
        row.w++;
        row.points += 2;
        if (box.period <= 3) row.rw++;
        if (!box.shootout.some(Boolean)) row.row++;
      } else if (box.period > 3) {
        row.otl++;
        if (box.forfeit !== side) row.points++;
      } else row.l++;
    }
  }
  return rows.sort(
    (a, b) =>
      b.points - a.points ||
      a.played - b.played ||
      b.rw - a.rw ||
      b.row - a.row ||
      b.w - a.w ||
      b.diff - a.diff ||
      b.gf - a.gf ||
      draw(season.seed, "tie" + a.team) - draw(season.seed, "tie" + b.team),
  );
}

export function seeds(season: Season, rows = standings(season)): number[][] {
  const all = rows.map((r) => r.team);
  if (season.teams.length === 8) return [all.slice(0, season.qualifiers)];
  return [0, 1].map((c) => {
    const ranked = all.filter((i) => Math.floor(i / 8) === c);
    const leaders = [0, 1].map((d) => ranked.find((i) => Math.floor(i / 4) === 2 * c + d)!);
    return [
      ...ranked.filter((i) => leaders.includes(i)),
      ...ranked.filter((i) => !leaders.includes(i)),
    ].slice(0, 4);
  });
}

function startRound(s: Season, groups: number[][]) {
  const round = (s.series.at(-1)?.round ?? 0) + 1;
  for (const [i, teams] of groups.entries()) {
    const best =
      teams.length === 4 || s.qualifiers === 2
        ? 3
        : s.qualifiers === 8 && groups.length === 1
          ? 7
          : 5;
    const title =
      (groups.length > 1 ? s.conferences[i] + " " : "") +
      (teams.length === 4 ? "Semifinal" : "Final");
    for (let j = 0; j < teams.length / 2; j++) {
      const id = "P" + round + "-" + i + "-" + j;
      s.series.push({
        id,
        title,
        round,
        high: teams[j],
        low: teams[teams.length - 1 - j],
        wins: [0, 0],
        best,
      });
    }
  }
}

function nextDay(s: Season) {
  if (s.day < s.days) {
    s.day++;
    return;
  }
  if (!s.series.length) startRound(s, seeds(s));
  let active = s.series.filter((r) => r.winner === undefined);
  if (!active.length) {
    const last = s.series.filter((r) => r.round === s.series.at(-1)!.round);
    if (last.length === 1) {
      s.champion = s.teams[last[0].winner!].id;
      return;
    }
    const winners = last.map((r) => r.winner!);
    // Preserve conference brackets after an upset. The best remaining seed
    // hosts game one, with league standings used between conference champions.
    const groups = winners.length === 4 ? [winners.slice(0, 2), winners.slice(2)] : [winners];
    const ranking =
      s.qualifiers === 8 && winners.length === 2 ? [standings(s).map((row) => row.team)] : seeds(s);
    groups.forEach((group, i) =>
      group.sort((a, b) => ranking[i].indexOf(a) - ranking[i].indexOf(b)),
    );
    startRound(s, groups);
    active = s.series.filter((r) => r.winner === undefined);
  }
  s.day++;
  for (const r of active) {
    const n = r.wins[0] + r.wins[1] + 1;
    const host = (r.best === 3 ? [1, 3] : r.best === 5 ? [1, 2, 5] : [1, 2, 6, 7]).includes(n);
    const code = r.id + "-" + n;
    s.games.push({
      id: s.id + "-" + code,
      day: s.day,
      seed: fnv1a(s.seed + "|" + code),
      series: r.id,
      away: host ? r.low : r.high,
      home: host ? r.high : r.low,
    });
  }
}

/** Idempotent game write and deterministic advancement. Immutable outside this call. */
export function finalize(season: Season, box: Box): Season {
  const i = season.games.findIndex((f) => f.id === box.id);
  const game = season.games[i];
  if (!game || game.box || season.champion) return season;
  if (
    game.day !== season.day ||
    box.seed !== game.seed ||
    box.teams[0] !== season.teams[game.away].id ||
    box.teams[1] !== season.teams[game.home].id ||
    box.score[0] === box.score[1] ||
    box.stats.length !== 40
  )
    throw Error("This result does not match the scheduled game.");
  const next = { ...season, games: season.games.slice(), series: structuredClone(season.series) };
  const finished = (next.games[i] = { ...game, box: structuredClone(box) });
  if (game.series) {
    const series = next.series.find((r) => r.id === game.series)!;
    const index = winner(finished) === series.high ? 0 : 1;
    series.wins[index]++;
    if (series.wins[index] > series.best / 2) series.winner = winner(finished);
  }
  if (!pending(next).length) nextDay(next);
  return next;
}

export type Total = {
  player: Player;
  team: number;
  slot: number;
  gp: number;
  stats: Stats;
  points: number;
};
export function seasonTotals(
  season: Season,
  phase: "regular" | "playoffs" | "final" = "regular",
): Total[] {
  const matches = season.games.filter(
    (g) =>
      g.box &&
      (phase === "regular"
        ? !g.series
        : phase === "playoffs"
          ? !!g.series
          : g.series && g.series === season.series.at(-1)?.id),
  );
  return season.teams.flatMap((t, team) => {
    const games = matches.filter((g) => inGame(g, team));
    return t.players.slice(0, 20).map((player, slot) => {
      const rows = games
        .map((g) => g.box!.stats[(team === g.away ? 0 : 20) + slot])
        .filter((r) => r.toi > 0);
      const stats = sumStats(rows);
      return { player, team, slot, gp: rows.length, stats, points: stats.goals + stats.assists };
    });
  });
}

export function finalsMvp(season: Season) {
  if (!season.champion) return undefined;
  const value = ({ stats: s }: Total) =>
    s.goals * 3 +
    s.assists * 2 +
    Math.min(3, s.blocks * 0.2) +
    s.shutouts * 4 +
    s.saves * 0.18 -
    (s.against - s.saves) * 1.2;
  return seasonTotals(season, "final")
    .filter((r) => season.teams[r.team].id === season.champion && r.gp)
    .sort((a, b) => value(b) - value(a))[0];
}

/** An automated coach rests their starter after heavy or consecutive work. */
export function nextStarter(s: Season, team: number) {
  const starter = s.teams[team].starter;
  const last = s.games.filter((g) => g.box && inGame(g, team)).slice(-2);
  const workload = (g: Fixture) => g.box!.stats[(g.away === team ? 0 : 20) + starter];
  const recent = last.at(-1);
  if (!recent || recent.day + 1 < s.day) return starter;
  if (
    workload(recent).against >= 35 ||
    (last.length === 2 &&
      last.every((g) => workload(g).toi > 1800) &&
      last[0].day + 1 === recent.day)
  )
    return 37 - starter;
  return starter;
}
