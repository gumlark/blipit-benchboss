import type { Season } from "@blipit/league";
import type { Slot, RecordGame } from "./store";

// A rename can move an old season to the top of the library. The newest
// completed title game still owns the champion shortcut.
export function mostRecentChampion(seasons: Season[], history: RecordGame[]) {
  const champions = seasons.filter((s) => s.champion && s.teams.some((t) => t.id === s.champion));
  const byId = new Map(champions.map((s) => [s.id, s]));
  for (const record of history) {
    const season = byId.get(record.seasonId);
    if (
      season &&
      season.games.some(
        (f) => f.box && f.id === record.box.id && f.series === season.series.at(-1)?.id,
      )
    )
      return season;
  }
  return champions[0];
}

function progress(season: Season) {
  const stage = season.series.at(-1)?.title ?? "Day " + season.day + " of " + season.days;
  const managed = season.teams[season.managed];
  return managed ? managed.name + " · " + stage : stage;
}
export function homeLeagues(seasons: Season[], slots: Slot[]) {
  const live = slots.filter((s) => s.game.phase !== "final").sort((a, b) => b.time - a.time);
  const latest = new Map<string, number>();
  for (const s of live) if (!latest.has(s.seasonId)) latest.set(s.seasonId, s.time);
  const leagues = seasons
    .filter((s) => !s.champion)
    .sort((a, b) => (latest.get(b.id) ?? 0) - (latest.get(a.id) ?? 0))
    .map((season) => ({ id: season.id, name: season.name, progress: progress(season) }));
  const exhibitions = live.filter((s) => !s.seasonId).slice(0, 1);
  const byLeague = leagues.flatMap((league) =>
    live.filter((slot) => slot.seasonId === league.id).map((slot) => ({ slot, league })),
  );
  return {
    leagues,
    games: [...byLeague, ...exhibitions.map((slot) => ({ slot, league: undefined }))],
  };
}
