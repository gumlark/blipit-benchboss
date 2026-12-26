import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { box, simulate, start } from "@blipit/engine";
import {
  createSeason,
  finalize,
  makeLeague,
  newStats,
  pending,
  standings,
  type Season,
  type Fixture,
  type Box,
} from "@blipit/league";
import { mostRecentChampion } from "./homeLeagues";
import { decode, openStore } from "./store";
import { mergeSeason, SeasonConflict, syncSeason } from "./synchronizedSeason";

const read = (row: Parameters<typeof decode>[0]) => decode(row) as Season;
function opening() {
  return createSeason({
    id: "stale",
    name: "First Season",
    seed: "stale",
    managed: -1,
    teams: makeLeague("stale", 8),
    days: 14,
    qualifiers: 4,
  });
}
function play(s: Season, f: Fixture) {
  const match = start(s.teams[f.away], s.teams[f.home], f.seed, {
    id: f.id,
    periodSeconds: 30,
    otSeconds: 10,
  });
  return finalize(s, box(simulate(match)));
}

it("preserves concurrent edits to names and managers without allowing stale changes to the frozen roster", () => {
  const s = opening();
  const other = { ...s, name: "Winter", managed: 3 };
  const local = structuredClone(s);
  local.teams[0].name = "Out of date";
  local.teams[0].players[0].name = "Wrong name";
  local.teams[1].players[0].passing = 10;
  local.divisions.reverse();
  local.name = "Spring";
  local.managed = 2;
  const result = mergeSeason(other, s, local);
  expect(result).toBe(other);
  expect(mergeSeason(s, s, local)).toMatchObject({ name: "Spring", managed: 2, teams: s.teams });
  expect(mergeSeason(other, other, { ...other, managed: 1 })).toBe(other);
  expect(mergeSeason(other, other, { ...other, managed: -1 })).toBe(other);
  expect(mergeSeason(other, undefined, s)).toBe(other);
  expect(mergeSeason(other, other, { ...other, name: "Finals" })).toEqual({
    ...other,
    name: "Finals",
  });
  local.teams[0].players.reverse();
  expect(() => mergeSeason(other, s, local)).toThrow(SeasonConflict);
  expect(() => mergeSeason(other, s, { ...s, seed: "different" })).toThrow(SeasonConflict);
});

it("merges independent current-day results and a concurrent rename through real RxDB revisions", async () => {
  const store = await openStore("iceparallelseasons");
  const items = store.db.items,
    base = opening();
  const write = (next: Season) => syncSeason(items, base, next, read);
  try {
    const first = await syncSeason(items, undefined, base, read);
    expect(first).toEqual(base);
    const submissions = base.games.slice(0, 4).map((f) => play(base, f));
    const stale = await items.findOne("season:stale").exec(true);
    await write({ ...base, name: "December", managed: 0 });
    // Deliberately hand RxDB an old document revision. A conflict retry must
    // merge against December, even when the calling tab knows only First Season.
    const oldQuery = items.findOne("season:stale");
    const retrieve = vi.spyOn(oldQuery, "exec").mockResolvedValueOnce(stale);
    const find = vi.spyOn(items, "findOne").mockReturnValueOnce(oldQuery);
    try {
      const after = await write(submissions[0]);
      expect(after.name).toBe("December");
      expect(after.managed).toBe(0);
    } finally {
      retrieve.mockRestore();
      find.mockRestore();
    }
    await Promise.all(submissions.slice(1).map(write));
    const merged = await write(base);
    expect(merged.day).toBe(2);
    expect(merged.games.filter((g) => g.box)).toHaveLength(4);
    expect(standings(merged).every((r) => r.played === 1)).toBe(true);
    expect(merged.name).toBe("December");
    expect(merged.managed).toBe(0);
    const replay = await write(submissions[0]);
    expect(replay).toEqual(merged);
  } finally {
    await store.db.close();
  }
  const reopened = await openStore("iceparallelseasons");
  try {
    expect(reopened.data.seasons).toHaveLength(1);
    expect(reopened.data.seasons[0].games.filter((g) => g.box)).toHaveLength(4);
    expect(reopened.data.seasons[0]).toMatchObject({ name: "December", day: 2, managed: 0 });
  } finally {
    await reopened.db.remove();
  }
}, 15000);

it("rejects a disputed box atomically, leaves the first result intact, and never revives an abandoned season", async () => {
  const store = await openStore("icedisputedseason"),
    items = store.db.items;
  const base = opening();
  const first = play(base, base.games[1]);
  try {
    await syncSeason(items, undefined, first, read);
    const second = play(structuredClone(first), first.games[0]);
    second.games[1].box!.stats[0].hits++;
    await expect(syncSeason(items, base, second, read)).rejects.toThrow(
      /different result.*stale-R1-1/,
    );
    const row = await items.findOne("season:stale").exec(true);
    expect(read(row)).toEqual(first);
    await row.remove();
    await expect(syncSeason(items, base, first, read)).rejects.toThrow(/removed/);
    expect(await items.findOne("season:stale").exec()).toBeNull();
  } finally {
    await store.db.remove();
  }
});

it("rejects incompatible database rows without attempting to repair them", async () => {
  const store = await openStore("icenewerseason"),
    items = store.db.items;
  try {
    const base = opening();
    const future = { id: "season:stale", v: 2, value: "{}" };
    await items.insert(future);
    await expect(syncSeason(items, base, base, read)).rejects.toThrow(/version/);
    expect((await items.findOne(future.id).exec(true)).toJSON()).toEqual(future);
  } finally {
    await store.db.remove();
  }
});

it("reconstructs postseason rounds from completed fixtures and ignores a supplied bracket, day and champion", () => {
  const base = opening();
  function finish(s: Season) {
    const f = pending(s)[0];
    const b: Box = {
      id: f.id,
      seed: f.seed,
      teams: [s.teams[f.away].id, s.teams[f.home].id],
      period: 3,
      periods: [
        [1, 0],
        [0, 0],
        [0, 0],
      ],
      score: [1, 0],
      shootout: [0, 0],
      shots: [1, 0],
      forfeit: -1,
      goals: [],
      stats: Array.from({ length: 40 }, newStats),
    };
    return finalize(s, b);
  }
  let current = base;
  while (current.day < 14) current = finish(current);
  let proposed = current;
  while (!proposed.champion) proposed = finish(proposed);
  const result = mergeSeason(current, base, {
    ...proposed,
    series: [],
    champion: "invalid",
    day: 100,
  });
  expect(result).toEqual(proposed);
  const older = { ...result, id: "older", name: "Recently renamed" };
  const last = result.games.filter((f) => f.box).at(-1)!;
  const history = [result, older].map((s) => ({
    seasonId: s.id,
    box: last.box!,
    teams: [s.teams[last.away], s.teams[last.home]] as [
      (typeof s.teams)[number],
      (typeof s.teams)[number],
    ],
  }));
  expect(mostRecentChampion([older, result], history)).toBe(result);
  expect(mostRecentChampion([older, result], [])).toBe(older);
  expect(current.series).toHaveLength(0);
  expect(mergeSeason(result, base, current)).toBe(result);
  const future = structuredClone(base);
  future.games[4].box = proposed.games[4].box;
  expect(() => mergeSeason(base, base, future)).toThrow(/schedule/);
});

it("orders leagues by last change, hides stale resumable slots and preserves the accepted career box", async () => {
  const store = await openStore("icechronologyseason");
  const s = opening(),
    f = s.games[0];
  const game = start(s.teams[f.away], s.teams[f.home], f.seed, {
    id: f.id,
    periodSeconds: 30,
    otSeconds: 10,
  });
  const played = play(s, f);
  const entry = { teams: game.teams, box: played.games[0].box!, seasonId: s.id };
  const disputed = structuredClone(entry);
  disputed.box.stats[0].hits++;
  const other = createSeason({
    id: "aaa",
    name: "Other",
    teams: makeLeague("other", 8),
    seed: "other",
    managed: -1,
    days: 14,
    qualifiers: 4,
  });
  await store.put("season:" + s.id, s);
  await store.put("season:" + other.id, other);
  await store.put("season:" + s.id, played);
  await store.put("record:" + f.id, entry);
  await store.put("record:" + f.id, entry);
  await expect(store.put("record:" + f.id, disputed)).rejects.toThrow(/schedule/);
  await store.put("slot:" + f.id, { game, seasonId: s.id, label: "Stale", time: 1 });
  await store.db.close();
  const restored = await openStore("icechronologyseason");
  try {
    expect(restored.data.slots).toHaveLength(0);
    expect(restored.data.history).toEqual([entry]);
    expect(restored.data.seasons.map((x) => x.id)).toEqual([s.id, other.id]);
    await restored.put("season:" + s.id);
    await expect(restored.put("season:" + s.id, s)).rejects.toThrow(/removed/);
  } finally {
    await restored.db.remove();
  }
});
