import { fnv1a } from "@blipit/sports-core/hash";
import { box } from "@blipit/engine";
import { createSeason, type Box, type Fixture, type Season, type Team } from "@blipit/league";
import { decode, type Library, type RecordGame, type Slot } from "./store";
import { exhibitionLimit } from "./synchronizedLibrary";
import { mergeSeason, same } from "./synchronizedSeason";

function invalid(reason: string): never {
  throw Error(reason + " Choose another backup or export a fresh copy from the original device.");
}

const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

// IDs appear verbatim in routes, row keys and roster selectors. Only accept
// unreserved URL characters, excluding dot segments and special object keys.
function identifier(id: unknown, label: string): string {
  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9._~-]+$/.test(id) ||
    [".", "..", "__proto__", "constructor", "prototype"].includes(id)
  )
    invalid("An invalid " + label + " ID was found.");
  return id;
}

function storageKey(kind: "slot" | "season" | "record", value: unknown) {
  const key = kind + ":" + identifier(object(value) ? value.id : undefined, kind);
  // The primary key in openStore's RxDB schema includes the prefix.
  if (key.length > 200) invalid("A " + kind + " ID is too long for local storage.");
  return key;
}

function row(id: string, payload: unknown) {
  try {
    return decode({ id, v: 1, value: JSON.stringify(payload) });
  } catch {
    invalid("The backup contains invalid or incompatible data for " + id + ".");
  }
}

function checkTeams(teams: Team[]) {
  const players = new Set<string>();
  for (const t of teams) {
    const id = identifier(t.id, "team");
    if (["game", "players", "new"].includes(id)) invalid("A team ID conflicts with a game page.");
    for (const player of t.players) {
      identifier(player.id, "player");
      if (players.has(player.id)) invalid("Two players in the same group of clubs share an ID.");
      players.add(player.id);
    }
  }
}

function checkScore(
  game: Pick<Box, "period" | "periods" | "score" | "shootout" | "shots" | "goals" | "stats">,
  final: boolean,
) {
  const { period, periods, score, shootout, shots } = game;
  const decided = final && shootout.some(Boolean);
  if (
    periods.length !== period ||
    ![score, shots, shootout, ...periods].every((pair) =>
      pair.every((n) => Number.isSafeInteger(n) && n >= 0),
    ) ||
    (final && score[0] === score[1]) ||
    (decided && shootout[0] === shootout[1]) ||
    score.some((total, i) => {
      const goals = periods.reduce((n, p) => n + p[i], 0);
      return total !== goals + Number(decided && shootout[i] > shootout[1 - i]);
    })
  )
    invalid("A game score disagrees with its periods or shootout.");

  // Shootout goals count in the tiebreak, never in the period log or on
  // an individual score sheet. Goals during a penalty shot do count.
  const remaining = periods.map((pair) => pair.slice());
  const goals = Array<number>(40).fill(0),
    assists = Array<number>(40).fill(0);
  for (const goal of game.goals) {
    const club = goal.player < 20 ? 0 : 1;
    const totals = remaining[goal.period - 1];
    if (
      !totals ||
      --totals[club] < 0 ||
      goal.helpers.length > 2 ||
      new Set(goal.helpers).size !== goal.helpers.length ||
      goal.helpers.some((i) => i === goal.player || i < 20 !== (club === 0))
    )
      invalid("The goal log disagrees with a period or a player’s team.");
    goals[goal.player]++;
    for (const i of goal.helpers) assists[i]++;
  }
  if (
    remaining.some((pair) => pair.some(Boolean)) ||
    game.stats.some((line, i) => line.goals !== goals[i] || line.assists !== assists[i])
  )
    invalid("The goal log disagrees with the score or a player’s totals.");
}

function checkSchedule(season: Season) {
  identifier(season.franchise, "franchise");
  if (season.id === "new" || !Number.isSafeInteger(season.year) || season.year < 1)
    invalid("A league has an invalid season ID or year.");
  checkTeams(season.teams);
  // Follow the same path as a competing tab. Replay only accepted box scores
  // against the seeded draw, so no supplied day, pairing or champion is trusted.
  let expected: Season;
  try {
    expected = mergeSeason(createSeason(season), undefined, season);
  } catch {
    invalid("A league result does not match its schedule.");
  }
  if (
    expected.day !== season.day ||
    expected.champion !== season.champion ||
    !same(expected.series, season.series) ||
    !same(expected.games, season.games)
  )
    invalid("A league schedule, playoff bracket or champion is inconsistent.");
}

type Match = { season: Season; fixture: Fixture };

function checkLineup({ season, fixture }: Match, teams: Team[]) {
  // As in recoverHistory, a backup goalie may start any particular night.
  // Compare to the season snapshot, never to today's editable club library.
  for (const [side, index] of [fixture.away, fixture.home].entries()) {
    const frozen = season.teams[index];
    if (!same({ ...teams[side], starter: frozen.starter }, frozen))
      invalid("A league game has a different lineup from its scheduled clubs.");
  }
}

/** Validate the hockey payload inside the portable file, preserving the order
 * of the original arrays. The row reader also gives callers detached data. */
export function validateBackup(data: unknown): Library {
  if (
    !object(data) ||
    Object.keys(data).length !== 4 ||
    !Array.isArray(data.teams) ||
    !Array.isArray(data.seasons) ||
    !Array.isArray(data.slots) ||
    !Array.isArray(data.history)
  )
    invalid("This file is missing a complete set of teams, seasons, saves and career records.");

  const teams = row("teams", data.teams) as Team[];
  checkTeams(teams);
  if (new Set(teams.map((t) => t.name.trim().toLowerCase())).size !== teams.length)
    invalid("Two saved clubs have the same name.");
  const leagues = new Set<string>();
  const active = new Set<string>();
  const schedule = new Map<string, Match>();
  const seasons = Array.from(data.seasons, (value: unknown) => {
    const season = row(storageKey("season", value), value) as Season;
    if (leagues.has(season.id)) invalid("Two seasons share an ID.");
    leagues.add(season.id);
    for (const fixture of season.games) {
      storageKey("record", fixture);
      if (schedule.has(fixture.id)) invalid("Two scheduled games share an ID.");
      if (fixture.box) checkScore(fixture.box, true);
      schedule.set(fixture.id, { season, fixture });
    }
    checkSchedule(season);
    if (!season.champion) {
      for (const team of season.teams) {
        if (active.has(team.id)) invalid("A club belongs to two active leagues.");
        active.add(team.id);
      }
    }
    return season;
  });

  const completed = new Map<string, RecordGame>();
  const history = Array.from(data.history, (value: unknown) => {
    const record = row(storageKey("record", object(value) && value.box), value) as RecordGame;
    const id = record.box.id;
    if (completed.has(id)) invalid("A game appears twice in career history.");
    checkTeams(record.teams);
    checkScore(record.box, true);
    if (record.seasonId) identifier(record.seasonId, "league");
    const match = schedule.get(id);
    // Abandoning a league keeps its played games. Only a retained league
    // can supply an authoritative fixture for comparison.
    if (match || leagues.has(record.seasonId)) {
      if (!match || match.season.id !== record.seasonId || !same(match.fixture.box, record.box))
        invalid("A career result does not match the league’s accepted game.");
      checkLineup(match, record.teams);
    }
    completed.set(id, record);
    return record;
  });

  let exhibitions = 0;
  const saved = new Set<string>();
  const slots = Array.from(data.slots, (value: unknown) => {
    const slot = row(storageKey("slot", object(value) && value.game), value) as Slot;
    const { game, seasonId } = slot;
    if (saved.has(game.id)) invalid("Two saved games share an ID.");
    saved.add(game.id);
    if (game.key !== parseInt(fnv1a(game.seed), 16))
      invalid("The saved game has the wrong seed key.");
    if (game.commands.some((command, i) => i > 0 && command.tick < game.commands[i - 1].tick))
      invalid("A saved game’s command order is inconsistent.");
    checkTeams(game.teams);
    checkScore(game, game.phase === "final");
    // A whistle, its penalty and a bench decision can share a simulation tick.
    let last = 0;
    for (const event of game.events) {
      if (event.tick < last || event.tick > game.tick)
        invalid("A saved game has plays out of order or beyond the saved clock.");
      last = event.tick;
    }
    const match = schedule.get(game.id);
    const record = completed.get(game.id);
    if (seasonId) {
      if (!match || match.season.id !== seasonId)
        invalid("A saved league game has no matching season or fixture.");
      if (
        record ||
        match.fixture.box ||
        match.season.champion ||
        match.fixture.day !== match.season.day ||
        match.fixture.seed !== game.seed ||
        !!match.fixture.series !== game.rules.playoff
      )
        invalid("A saved league game conflicts with the current schedule.");
      checkLineup(match, game.teams);
    } else {
      if (++exhibitions > exhibitionLimit)
        invalid("The backup has more than three exhibition saves.");
      if (match) invalid("An exhibition save uses a league game ID.");
      // A final can survive a crash just before its career write. Leave the
      // missing record to normal recovery, but never overwrite a different one.
      if (
        record &&
        (record.seasonId ||
          game.phase !== "final" ||
          !same(record.box, box(game)) ||
          !same(record.teams, game.teams))
      )
        invalid("An exhibition save conflicts with its career record.");
    }
    return slot;
  });
  return { teams, seasons, slots, history };
}
