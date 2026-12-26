import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { box, start, simulate } from "@blipit/engine";
import {
  makeLeague,
  createSeason,
  finalize,
  newStats,
  type Season,
  type Fixture,
  type Box,
} from "@blipit/league";
import { decode, openStore, type RecordGame } from "./store";
import { recoverHistory, recordTime } from "./recoverHistory";

function build(id = "cup", size = 8) {
  return createSeason({
    id,
    seed: id,
    name: "Cup " + id,
    teams: makeLeague(id, size),
    days: size === 16 ? 60 : 14,
    qualifiers: size === 16 ? 8 : 4,
    managed: -1,
  });
}
function match(s: Season, f: Fixture): Box {
  const stats = Array.from({ length: 40 }, newStats);
  Object.assign(stats[0], { shots: 1, goals: 1, toi: 200 });
  Object.assign(stats[19], { saves: 2, against: 2, toi: 3600, shutouts: 1 });
  Object.assign(stats[38], { against: 1, toi: 3600 });
  return {
    id: f.id,
    seed: f.seed,
    teams: [s.teams[f.away].id, s.teams[f.home].id],
    stats,
    period: 3,
    periods: [
      [1, 0],
      [0, 0],
      [0, 0],
    ],
    score: [1, 0],
    shootout: [0, 0],
    shots: [1, 2],
    forfeit: -1,
    goals: [{ period: 1, clock: 200, player: 0, helpers: [], type: "EV" }],
  };
}
function one(id = "cup") {
  const s = build(id);
  return finalize(s, match(s, s.games[0]));
}
const firstKey = (s: Season) => "record:" + s.games[0].id;

function exhibition(id: string, time: number) {
  const [away, home] = makeLeague();
  const game = simulate(
    start({ ...away, starter: 19 }, home, "winter0", { id, periodSeconds: 30, otSeconds: 10 }),
  );
  return { game, label: "Exhibition", time, seasonId: "" };
}

it("repairs an interrupted exhibition from its frozen final once, in save order across reloads", async () => {
  const store = await openStore("iceexhibitionhistory");
  const slot = exhibition("interrupted", 100);
  const expected = {
    box: box(slot.game),
    teams: slot.game.teams,
    seasonId: "",
    recoveredTime: 100,
  };
  const key = "record:" + slot.game.id;
  await store.put("slot:" + slot.game.id, slot);
  await store.put("teams", makeLeague());
  await store.put("record:newer", {
    box: { ...expected.box, id: "newer" },
    teams: expected.teams,
    seasonId: "",
  });
  await store.db.close();

  const reopened = await openStore("iceexhibitionhistory");
  expect(reopened.error).toBe("");
  expect(reopened.data.history.map((r) => r.box.id)).toEqual(["newer", slot.game.id]);
  expect(reopened.data.history[1]).toEqual(expected);
  expect(reopened.data.slots[0]).toEqual(slot);
  expect(reopened.data.teams[0].starter).toBe(18);
  const row = await reopened.db.items.findOne(key).exec(true);
  expect(decode(row)).toEqual(expected);
  await reopened.db.close();

  const again = await openStore("iceexhibitionhistory");
  try {
    expect(again.data.history).toEqual(reopened.data.history);
    expect((await again.db.items.findOne(key).exec(true)).revision).toBe(row.revision);
  } finally {
    await again.db.remove();
  }
});

it("skips live games, league slots and protected or racing results when recovering exhibitions", async () => {
  const store = await openStore("iceexhibitionguards");
  const items = store.db.items;
  try {
    const slot = exhibition("protected", 200);
    const season = build();
    const live = start(...slot.game.teams, "winter0", { id: "live" });
    const saved = [
      { id: "record:protected", v: 2, value: "unreadable" },
      {
        id: "record:racing",
        v: 1,
        value: JSON.stringify({
          box: { ...box(slot.game), id: "racing", seed: "different" },
          teams: slot.game.teams,
          seasonId: "",
        }),
      },
    ];
    await items.bulkInsert(saved);
    const insert = vi.spyOn(items, "bulkInsert");
    const result = await recoverHistory(
      items,
      [{ entry: season, time: 300 }],
      new Set(["record:protected"]),
      [
        slot,
        { ...slot, game: live },
        { ...slot, game: { ...slot.game, id: "league" }, seasonId: "deleted" },
        { ...slot, game: { ...slot.game, id: season.games[0].id } },
        { ...slot, game: { ...slot.game, id: "racing" } },
      ],
    );
    expect(result).toEqual([]);
    expect(insert).toHaveBeenCalledOnce();
    expect(insert.mock.calls[0][0].map((r) => r.id)).toEqual(["record:racing"]);
    for (const row of saved) expect((await items.findOne(row.id).exec(true)).toJSON()).toEqual(row);
  } finally {
    await store.db.remove();
  }
});

it("restores a real missing away backup appearance, preserves frozen team data, and persists chronology across two reloads", async () => {
  const s = build(),
    f = s.games[0];
  const played = simulate(
    start({ ...s.teams[f.away], starter: 19 }, s.teams[f.home], f.seed, {
      id: f.id,
      periodSeconds: 40,
      otSeconds: 20,
    }),
  );
  const final = box(played);
  const season = finalize(s, final);
  const friendly = { teams: played.teams, box: { ...final, id: "friendly" }, seasonId: "" };
  const store = await openStore("icelostfinal");
  await store.put("season:" + s.id, season);
  await store.put("record:friendly", friendly);
  await store.db.close();

  const reopened = await openStore("icelostfinal");
  expect(reopened.error).toBe("");
  expect(reopened.data.history.map((r) => r.box.id)).toEqual(["friendly", f.id]);
  const restored = reopened.data.history[1];
  expect(restored.teams).toEqual(played.teams);
  expect(restored.box).toEqual(final);
  expect(reopened.data.seasons[0].teams[f.away].starter).toBe(18);
  const revision = (await reopened.db.items.findOne(firstKey(s)).exec(true)).revision;
  await reopened.db.close();

  const next = await openStore("icelostfinal");
  try {
    expect(next.data.history.map((r) => r.box.id)).toEqual(["friendly", f.id]);
    expect(next.data.history).toEqual(reopened.data.history);
    expect((await next.db.items.findOne(firstKey(s)).exec(true)).revision).toBe(revision);
  } finally {
    await next.db.remove();
  }
});

it("preserves unreadable and disputed rows, including a late incompatible write absent from the first scan", async () => {
  const store = await openStore("iceprotectedhistory"),
    items = store.db.items;
  try {
    const a = one("protected"),
      b = one("late"),
      c = one("disputed");
    const disputed = {
      box: structuredClone(c.games[0].box!),
      teams: [c.teams[c.games[0].away], c.teams[c.games[0].home]],
      seasonId: c.id,
    };
    disputed.box.stats[0].hits++;
    const originals = [
      { id: firstKey(a), v: 2, value: "future" },
      { id: firstKey(b), v: 1, value: "{" },
      { id: firstKey(c), v: 1, value: JSON.stringify(disputed) },
    ];
    await items.bulkInsert(originals);
    const scan = new Set([firstKey(a)]);
    const insert = vi.spyOn(items, "bulkInsert");
    const recovered = await recoverHistory(
      items,
      [a, b, c].map((entry) => ({ entry, time: 1234 })),
      scan,
    );
    expect(recovered).toEqual([]);
    expect(insert).toHaveBeenCalledOnce();
    expect(insert.mock.calls[0][0].map((r) => r.id)).not.toContain(firstKey(a));
    for (const row of originals)
      expect((await items.findOne(row.id).exec(true)).toJSON()).toEqual(row);
  } finally {
    await store.db.remove();
  }
});

it("uses a racing tab's exact box once and only once and leaves an ambiguous goalie change unresolved", async () => {
  const store = await openStore("icerecoveryrace"),
    items = store.db.items;
  try {
    const s = one();
    const b = s.games[0].box!;
    b.stats[18].toi = 600;
    b.stats[19].toi = 3000;
    const snapshot = structuredClone(s);
    const season = { entry: s, time: 1500 };
    const seen = new Set<string>();
    const [a, both] = await Promise.all([
      recoverHistory(items, [season], seen),
      recoverHistory(items, [season], new Set()),
    ]);
    expect(a).toHaveLength(1);
    expect(both).toHaveLength(1);
    expect(a[0].entry.teams[0].starter).toBe(18);
    expect([a[0].time, both[0].time]).toEqual([1500, 1500]);
    expect(a[0].entry.box).toEqual(b);
    expect(both[0].entry.box).toEqual(b);
    expect(await items.find().exec()).toHaveLength(1);
    expect(await recoverHistory(items, [season], seen)).toEqual([]);
    const recovered = decode(await items.findOne(firstKey(s)).exec(true)) as RecordGame;
    expect(recovered.box).toEqual(b);
    a[0].entry.teams[0].players[0].name = "Changed";
    a[0].entry.box.stats[0].goals = 42;
    expect(s).toEqual(snapshot);
  } finally {
    await store.db.remove();
  }
});

it("orders gaps around surviving later days and refuses invalid recovered times", async () => {
  const store = await openStore("icerecoverytime"),
    items = store.db.items;
  try {
    const old = one("older"),
      s = build("current");
    for (const i of [0, 4, 8]) s.games[i].box = match(s, s.games[i]);
    const f = s.games[4];
    const anchor = {
      box: f.box!,
      teams: [s.teams[f.away], s.teams[f.home]],
      seasonId: s.id,
      recoveredTime: 200,
    };
    const id = "record:" + f.id;
    await items.insert({ id, v: 1, value: JSON.stringify(anchor) });
    const rows = await recoverHistory(
      items,
      [
        { entry: s, time: 300 },
        { entry: old, time: 100 },
      ],
      new Set([id]),
    );
    expect(rows.map((r) => r.entry.box.id)).toEqual([
      old.games[0].id,
      s.games[0].id,
      s.games[8].id,
    ]);
    expect(rows[1].time).toBeLessThan(200);
    expect(rows[2].time).toBe(300);
    for (const value of [undefined, "2", -1, NaN, Infinity, 301]) {
      const record = { ...rows[0].entry, recoveredTime: value };
      expect(recordTime(record, 300)).toBe(300);
    }
  } finally {
    await store.db.remove();
  }
});

it("repairs 480 completed fixtures in bounded batches and performs no writes or lookups on a clean scan", async () => {
  const store = await openStore("icerecoveryfull"),
    items = store.db.items;
  try {
    const season = build("big", 16);
    for (const fixture of season.games) fixture.box = match(season, fixture);
    const scan = new Set<string>(),
      snapshot = [{ entry: season, time: 1750000000000 }];
    const insert = vi.spyOn(items, "bulkInsert"),
      lookup = vi.spyOn(items, "findByIds");
    const result = await recoverHistory(items, snapshot, scan);
    expect(result).toHaveLength(480);
    expect(scan.size).toBe(480);
    expect(result.map((r) => r.entry.box.id)).toEqual(season.games.map((f) => f.id));
    expect(result.every((r, i) => !i || r.time > result[i - 1].time)).toBe(true);
    expect(insert.mock.calls.length).toBeGreaterThan(1);
    expect(insert.mock.calls.every(([rows]) => rows.length <= 32)).toBe(true);
    insert.mockClear();
    expect(await recoverHistory(items, snapshot, scan)).toEqual([]);
    expect(insert).not.toHaveBeenCalled();
    expect(lookup).not.toHaveBeenCalled();
  } finally {
    await store.db.remove();
  }
}, 15000);

it("keeps an older year's games before its sequel despite a later rename and independent leagues", async () => {
  const store = await openStore("icehistoryrollover"),
    items = store.db.items;
  try {
    const old = one("first"),
      other = one("other");
    const newer = createSeason({ ...old, year: 2, id: "second", seed: "second" });
    const f = newer.games[0];
    f.box = match(newer, f);
    const anchor = {
      box: f.box,
      teams: [newer.teams[f.away], newer.teams[f.home]],
      seasonId: newer.id,
      recoveredTime: 200,
    };
    await items.insert({ id: firstKey(newer), v: 1, value: JSON.stringify(anchor) });
    const mixed = [
      { entry: { ...old, name: "Later rename" }, time: 500 },
      { entry: other, time: 350 },
      { entry: newer, time: 400 },
    ];
    const records = await recoverHistory(items, mixed, new Set([firstKey(newer)]));
    expect(records.map((r) => r.entry.seasonId)).toEqual([old.id, other.id]);
    expect(records[0].time).toBeLessThan(200);
    expect(records[1].time).toBe(350);
  } finally {
    await store.db.remove();
  }
});

it("avoids malformed historical statistics and does not overwrite incompatible protected career keys", async () => {
  const store = await openStore("icebadstat");
  const bad = one("incompatible"),
    s = one("intact");
  bad.games[0].box!.stats[0].toi = NaN;
  const f = s.games[1];
  f.box = match(s, f);
  const damaged = {
    teams: [s.teams[f.away], s.teams[f.home]],
    box: structuredClone(f.box),
    seasonId: s.id,
  };
  damaged.box.stats[19].saves = NaN;
  const originals = [
    { id: "season:" + bad.id, v: 1, value: JSON.stringify(bad) },
    { id: "record:" + f.id, v: 1, value: JSON.stringify(damaged) },
  ];
  await store.db.items.bulkInsert(originals);
  await store.put("season:" + s.id, s);
  await store.db.close();
  const reopened = await openStore("icebadstat");
  try {
    expect(reopened.error).toMatch(/incompatible/i);
    expect(reopened.data.seasons.map((r) => r.id)).toEqual([s.id]);
    expect(reopened.data.history.map((r) => r.box.id)).toEqual([s.games[0].id]);
    expect(await reopened.db.items.findOne(firstKey(bad)).exec()).toBeNull();
    for (const row of originals)
      expect((await reopened.db.items.findOne(row.id).exec(true)).toJSON()).toEqual(row);
  } finally {
    await reopened.db.remove();
  }
});
