import { sumStats, type Season, type Stats, type Team, type Box } from "@blipit/league";
import type { RecordGame } from "./store";

type Line = {
  box: Box;
  teams: readonly Team[];
  side: number;
  v: Stats;
  season?: Season;
  day?: number;
  fixture?: string;
  playoff?: boolean;
};
export type RecordPart = {
  key: string;
  group?: string;
  label: string;
  note?: string;
  games: Line[];
  total?: boolean;
};
export const periodKey = (s: Season, playoff: boolean) => s.id + (playoff ? "/po" : "/rs");

/** First resolve against the frozen team on each schedule. History also contains exhibitions
 * and completed games retained after a league was removed. Never guess those games' phase. */
export function cardHistory(id: string, seasons: Season[], records: RecordGame[], club?: string) {
  const seen = new Set<string>(),
    regular: Line[] = [],
    playoffs: Line[] = [],
    older: Line[] = [],
    exhibition: Line[] = [];
  const rows: RecordPart[] = [];
  const gamesById = new Map<string, Line>();
  const append = (game: Line, bucket: Line[]) => {
    if (game.v.toi <= 0 || seen.has(game.box.id)) return;
    seen.add(game.box.id);
    bucket.push(game);
    gamesById.set(game.box.id, game);
  };
  const groups = new Map<string, Season[]>();
  for (const s of seasons) {
    const group = groups.get(s.franchise) ?? [];
    group.push(s);
    groups.set(s.franchise, group);
  }
  for (const group of groups.values())
    for (const s of group.sort((a, b) => b.year - a.year)) {
      const index = s.teams.findIndex(
        (t) => (!club || club === t.id) && t.players.some((p) => p.id === id),
      );
      if (index < 0) continue;
      const t = s.teams[index],
        slot = t.players.findIndex((p) => p.id === id);
      for (const playoff of [false, true]) {
        const fixtures = s.games.filter(
          (g) => !!g.series === playoff && (g.home === index || g.away === index),
        );
        if (playoff && !fixtures.length) continue;
        const games: Line[] = [];
        if (slot < 20)
          for (const f of fixtures.slice().reverse()) {
            if (!f.box) continue;
            const side = Number(f.home === index);
            append(
              {
                box: f.box,
                teams: [s.teams[f.away], s.teams[f.home]],
                v: f.box.stats[side * 20 + slot],
                side,
                season: s,
                fixture: f.id,
                day: f.day,
                playoff,
              },
              games,
            );
          }
        (playoff ? playoffs : regular).push(...games);
        rows.push({
          key: periodKey(s, playoff),
          group: s.name,
          label: "Season " + s.year + (playoff ? " · Playoffs" : ""),
          note: [t.abbr, slot >= 20 ? "Scratch" : "", s.champion === t.id ? "Champions" : ""]
            .filter(Boolean)
            .join(" · "),
          games,
        });
      }
    }
  for (const { box, teams, seasonId } of records) {
    if (seen.has(box.id)) continue;
    const side = teams.findIndex(
      (t) => (!club || club === t.id) && t.players.slice(0, 20).some((p) => p.id === id),
    );
    if (side < 0) continue;
    const slot = teams[side].players.findIndex((p) => p.id === id);
    append({ box, teams, side, v: box.stats[20 * side + slot] }, seasonId ? older : exhibition);
  }
  if (regular.length || rows.length)
    rows.push({
      key: "career",
      label: "Career",
      note: "Regular season",
      games: regular,
      total: true,
    });
  if (playoffs.length)
    rows.push({ key: "playoffs", label: "Playoffs", games: playoffs, total: true });
  if (older.length)
    rows.push({ key: "older", label: "Earlier leagues", note: "Phase unknown", games: older });
  if (exhibition.length) rows.push({ key: "exhibition", label: "Exhibition", games: exhibition });
  const all = [...gamesById.values()];
  const order = new Map(records.map((r, i) => [r.box.id, i]));
  // The saved record order is authoritative. A restored league may also have games
  // older than the device history. Keep these in season order, newest fixtures first.
  all.sort((a, b) => {
    const ia = order.get(a.box.id),
      ib = order.get(b.box.id);
    if (ia !== undefined || ib !== undefined) return (ia ?? Infinity) - (ib ?? Infinity);
    return (
      (b.season?.year ?? 0) - (a.season?.year ?? 0) ||
      Number(!!b.playoff) - Number(!!a.playoff) ||
      (b.day ?? 0) - (a.day ?? 0)
    );
  });
  const league = all.filter((g) => !!g.season || older.includes(g));
  return { rows, all, league };
}

export function summarize(games: Line[]) {
  return sumStats(games.map((g) => g.v));
}
export function cardFact(lines: Line[], goalie: boolean) {
  if (!lines.length) return;
  const score = (v: Stats) => (goalie ? v.saves : v.goals + v.assists);
  const peak = lines.reduce((a, b) => (score(b.v) > score(a.v) ? b : a));
  const v = peak.v;
  const opponent = peak.teams[1 - peak.side];
  const where = " against the " + opponent.name + (peak.day ? " on day " + peak.day : "") + ".";
  if (goalie && v.saves)
    return (
      v.saves + " " + (v.saves === 1 ? "save" : "saves") + " on " + v.against + " shots" + where
    );
  if (!goalie && v.goals + v.assists)
    return (
      v.goals +
      " " +
      (v.goals === 1 ? "goal" : "goals") +
      " and " +
      v.assists +
      " " +
      (v.assists === 1 ? "assist" : "assists") +
      where
    );
  const longest = lines.reduce((a, b) => (b.v.toi > a.v.toi ? b : a));
  const n = Math.ceil(longest.v.toi);
  return (
    "The longest appearance in this selection lasted " +
    Math.floor(n / 60) +
    ":" +
    String(n % 60).padStart(2, "0") +
    " against the " +
    longest.teams[1 - longest.side].name +
    "."
  );
}
