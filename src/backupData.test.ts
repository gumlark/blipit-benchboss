import { fnv1a } from "@blipit/sports-core/hash";
import { expect, it } from "vitest";
import { box, coach, simulate, start, step } from "@blipit/engine";
import {
  createSeason,
  finalize,
  makeLeague,
  pending,
  type Fixture,
  type Season,
} from "@blipit/league";
import { validateBackup } from "./backupData";
import type { Library } from "./store";

const empty: Library = { teams: [], seasons: [], slots: [], history: [] };
function fixtureGame(s: Season, f: Fixture) {
  return start({ ...s.teams[f.away], starter: 19 }, s.teams[f.home], f.seed, {
    id: f.id,
    playoff: !!f.series,
    // Give playoff overtime enough time for a rush before each horn.
    periodSeconds: f.series ? 60 : 5,
    otSeconds: 2,
  });
}
function games(): Library {
  const teams = makeLeague("portable", 8);
  const league = createSeason({
    teams,
    id: "cup",
    days: 14,
    qualifiers: 2,
    name: "Winter Cup",
    seed: "winter",
    managed: -1,
  });
  const completed = simulate(fixtureGame(league, league.games[0]));
  const season = finalize(league, box(completed));
  const live = fixtureGame(season, pending(season)[0]);
  coach(live, 0, { pressure: 65 }); // Another event on the opening tick.
  for (let tick = 0; tick < 14; tick++) step(live);
  const friendly = simulate(
    start(teams[0], teams[1], "evening", {
      id: "z-cup-warmup",
      periodSeconds: 4,
      otSeconds: 2,
    }),
  );
  return {
    teams,
    seasons: [season],
    slots: [
      { game: live, label: "Day one", time: 12, seasonId: season.id },
      { game: friendly, label: "Warmup", time: 11, seasonId: "" },
    ],
    history: [
      { box: box(friendly), teams: friendly.teams, seasonId: "" },
      { box: box(completed), teams: completed.teams, seasonId: season.id },
    ],
  };
}
const source = games();
const snapshot = (): Library => JSON.parse(JSON.stringify(source));

it("round-trips real league and exhibition games, preserving order and equal-tick events", () => {
  const original = snapshot();
  const restored = validateBackup(original);
  expect(restored).toStrictEqual(original);
  const [slot] = restored.slots;
  expect(slot.game.events.slice(0, 2).map((event) => event.tick)).toEqual([0, 0]);
  expect(restored.history.map((r) => r.box.id)).toEqual(["z-cup-warmup", "cup-R1-0"]);
  expect(box(simulate(slot.game))).toEqual(box(simulate(structuredClone(original.slots[0].game))));
  expect(original).toStrictEqual(snapshot());
});

it("allows an empty library, detached historical rosters and abandoned leagues", () => {
  expect(validateBackup(empty)).toStrictEqual(empty);
  const data = snapshot();
  data.slots.shift();
  data.seasons = [];
  data.teams[0].name = "Renamed";
  data.teams.splice(1, 1);
  expect(validateBackup(data)).toStrictEqual(data);
  data.teams = [];
  expect(validateBackup(data)).toStrictEqual(data);
});

it("keeps recoverable finals and version-one checkpoints without fabricating records", () => {
  const data = snapshot();
  data.history = [];
  const [slot] = data.slots;
  slot.game.version = 1;
  delete slot.game.rules.reliefTiebreak;
  expect(validateBackup(data)).toStrictEqual(data);
  simulate(slot.game);
  const wire = JSON.parse(JSON.stringify(data));
  expect(validateBackup(wire)).toStrictEqual(wire);
});

it("accepts a real bracket through the championship and allows a club to return next season", () => {
  let season = snapshot().seasons[0];
  while (!season.champion) {
    const f = pending(season)[0];
    season = finalize(season, box(simulate(fixtureGame(season, f))));
  }
  const next = createSeason({ ...season, id: "year-two", year: 2, seed: "second" });
  const data = { ...empty, seasons: [next, season] };
  expect(validateBackup(data)).toStrictEqual(data);
  season.champion = season.teams.find((t) => t.id !== season.champion)!.id;
  expect(() => validateBackup(data)).toThrow(/champion/);
});

it("keeps a sixteen-club season independent from changes to the team list", () => {
  const season = createSeason({
    ...source.seasons[0],
    teams: makeLeague("large", 16),
    days: 60,
    qualifiers: 8,
  });
  const clubs = structuredClone(season.teams);
  clubs[0].primary = "#ababab";
  clubs.pop();
  const data = {
    ...empty,
    teams: clubs,
    seasons: [season],
    slots: [
      {
        seasonId: season.id,
        game: fixtureGame(season, season.games[0]),
        label: "Season opener",
        time: 1,
      },
    ],
  };
  expect(validateBackup(data)).toStrictEqual(data);
});

it("counts only exhibition games against the three-save limit", () => {
  const data = snapshot();
  const [first, second] = data.teams;
  const add = (id: string) =>
    data.slots.push({
      seasonId: "",
      label: "Exhibition",
      time: 5,
      game: start(first, second, id, { id }),
    });
  add("extra-one");
  add("extra-two");
  expect(validateBackup(data)).toStrictEqual(data);
  add("extra-three");
  expect(() => validateBackup(data)).toThrow(/three exhibition saves/);
});

it.each([
  null,
  [],
  { ...empty, slots: null },
  { ...empty, teams: {} },
  { ...empty, history: [undefined] },
  { ...empty, other: [] },
])("rejects a missing or malformed collection %#", (data) =>
  expect(() => validateBackup(data)).toThrow(/backup/i),
);

const corruptions: [string, (d: Library) => void, RegExp][] = [
  ["outdated game", (d) => Object.assign(d.slots[0].game, { version: 0 }), /slot/],
  ["missing player", (d) => d.slots[0].game.players.pop(), /slot/],
  ["broken team", (d) => (d.teams[0].home = "orange"), /teams/],
  ["missing season schedule", (d) => d.seasons[0].games.pop(), /season/],
  ["missing goalie stats", (d) => d.history[0].box.stats.pop(), /record/],
  ["path escape", (d) => (d.teams[0].id = "../new"), /team ID/],
  ["unsafe historical player", (d) => (d.history[0].teams[0].players[0].id = "p#1"), /player ID/],
  ["reserved game key", (d) => (d.slots[0].game.id = "__proto__"), /slot ID/],
  ["oversized storage key", (d) => (d.slots[0].game.id = "x".repeat(196)), /too long/],
  ["duplicate players", (d) => (d.teams[0].players[0].id = d.teams[1].players[0].id), /players/],
  ["duplicate seasons", (d) => d.seasons.push(d.seasons[0]), /share an ID/],
  ["duplicate saves", (d) => d.slots.push(d.slots[0]), /share an ID/],
  ["duplicate career record", (d) => d.history.push(d.history[0]), /twice/],
  [
    "duplicate club in two active seasons",
    (d) => d.seasons.push(createSeason({ ...d.seasons[0], id: "another", franchise: "other" })),
    /two active/,
  ],
  [
    "reused fixture ID across seasons",
    (d) => {
      const other = createSeason({ ...d.seasons[0], id: "other", year: 2 });
      other.games[1].id = d.seasons[0].games[0].id;
      d.seasons.push(other);
    },
    /scheduled games/,
  ],
  ["wrong league seed", (d) => (d.seasons[0].games[0].box!.seed = "bad"), /schedule/],
  ["fabricated playoff day", (d) => (d.seasons[0].day = 15), /schedule/],
  ["orphaned game", (d) => (d.slots[0].seasonId = "removed"), /matching season/],
  ["orphaned league", (d) => (d.seasons = []), /matching season/],
  ["a league save presented as an exhibition", (d) => (d.slots[0].seasonId = ""), /league game ID/],
  [
    "wrong game seed even with a matching key",
    (d) => {
      const game = d.slots[0].game;
      game.seed = "bad";
      game.key = parseInt(fnv1a(game.seed), 16);
    },
    /schedule/,
  ],
  ["wrong overtime rules", (d) => (d.slots[0].game.rules.playoff = true), /schedule/],
  ["swapped clubs", (d) => d.slots[0].game.teams.reverse(), /lineup/],
  ["out-of-order events", (d) => (d.slots[0].game.events[0].tick = 1), /out of order/],
  [
    "future event",
    (d) => (d.slots[0].game.events.at(-1)!.tick = d.slots[0].game.tick + 1),
    /clock/,
  ],
  [
    "already accepted save",
    (d) => (d.slots[0].game = fixtureGame(d.seasons[0], d.seasons[0].games[0])),
    /schedule/,
  ],
  [
    "locked future day",
    (d) => (d.slots[0].game = fixtureGame(d.seasons[0], d.seasons[0].games[4])),
    /schedule/,
  ],
  ["record referring to another fixture", (d) => (d.history[1].box.id = "wrong"), /accepted/],
  ["frozen score edited", (d) => d.history[1].box.score[0]++, /score/],
  ["career stats changed", (d) => d.history[1].box.stats[3].shots++, /accepted/],
  ["edited historical lineup", (d) => d.history[1].teams[0].players.reverse(), /record|lineup/],
  [
    "exhibition ID already used for a different final",
    (d) => (d.history[0].box.seed = "different"),
    /exhibition save/i,
  ],
];
it.each(corruptions)("rejects %s", (_title, damage, issue) => {
  const data = snapshot();
  damage(data);
  expect(() => validateBackup(data)).toThrow(issue);
});
