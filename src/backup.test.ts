import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { box, coach, setManager, simulate, start, step, type Game } from "@blipit/engine";
import { createSeason, finalize, lock, makeLeague } from "@blipit/league";
import { encodeFile, inspectFile, maxFileBytes } from "@gumlark/blipit-saves";
import { exportProgress, reviewProgress, stageProgress } from "./backup";
import { listLibraries, originalLibrary, selectedLibrary } from "./librarySelection";
import { openStore, type Library, type Slot } from "./store";

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    key: (i: number) => [...values.keys()][i] ?? null,
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => {
      values.set(k, String(v));
    },
    removeItem: (k: string) => values.delete(k),
    clear: () => values.clear(),
  };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", storage());
  vi.stubGlobal("sessionStorage", storage());
  localStorage.setItem("ice:settings:v1", '{"alerts":true}');
  sessionStorage.setItem("ice:current", "unrelated");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const stamp = { game: "dynasty", kind: "progress", schemaVersion: 1 } as const;
const quick = { periodSeconds: 15, otSeconds: 5 };
const file = (bytes: Uint8Array<ArrayBuffer>) => new Blob([bytes]);
async function original() {
  const store = await openStore(originalLibrary);
  const teams = makeLeague("sauvegarde");
  teams[0] = lock({ ...teams[0], name: "Éclairs du Nord" });
  const game = start(teams[0], teams[1], "winter0", { ...quick, id: "save-A" });
  for (let i = 0; i < 42; i++) step(game);
  setManager(game, 0);
  coach(game, 0, { strategy: "Protect" });
  setManager(game, -1);
  const slot: Slot = { game, time: 12345, label: "Après la mise au jeu", seasonId: "" };
  await store.put("teams", teams);
  await store.put("slot:" + game.id, slot);
  const data: Library = { teams, slots: [slot], seasons: [], history: [] };
  return { store, slot, data };
}

it("round-trips a binary Dynasty file and continues the same game in an independent copy", async () => {
  const { store, slot, data } = await original();
  try {
    const bytes = await exportProgress(store.db);
    expect(new TextDecoder().decode(bytes.slice(0, 6))).toBe("BLIPIT");
    const header = await inspectFile(bytes);
    expect(header).toMatchObject(stamp);
    const reviewed = await reviewProgress(file(bytes));
    expect(reviewed).toEqual({ created: header.created, data });
    const name = await stageProgress(reviewed.data);
    expect(name).not.toBe(originalLibrary);
    expect(listLibraries().map((library) => library.name)).toEqual([originalLibrary, name]);
    expect(selectedLibrary()).toBe(originalLibrary);
    expect(localStorage.getItem("ice:settings:v1")).toBe('{"alerts":true}');
    expect(sessionStorage.getItem("ice:current")).toBe("unrelated");
    const copy = await openStore(name);
    try {
      expect(copy.error).toBe("");
      expect(copy.data).toEqual(data);
      const saved = copy.data.slots[0];
      const resumed = saved.game;
      expect(resumed.key).toBe(slot.game.key);
      expect(resumed.teams[0].name).toBe("Éclairs du Nord");
      expect(resumed.events.slice(-3).map((e) => [e.tick, e.text])).toEqual([
        [42, "Managing Éclairs du Nord"],
        [42, resumed.teams[0].abbr + " · strategy Protect"],
        [42, "Both benches on auto"],
      ]);
      expect(resumed.commands).toEqual(slot.game.commands);
      expect(simulate(resumed)).toEqual(simulate(structuredClone(slot.game)));
      await copy.put("slot:" + resumed.id, saved);
      expect((await reviewProgress(file(await exportProgress(store.db)))).data).toEqual(data);
    } finally {
      await copy.db.remove();
    }
  } finally {
    await store.db.remove();
  }
});

it("preserves seasons and career chronology across a bulk write and excludes stale league saves", async () => {
  const { store, slot } = await original();
  try {
    const season = (id: string) =>
      createSeason({
        id,
        teams: makeLeague(id, 8),
        name: id,
        seed: id,
        days: 14,
        qualifiers: 4,
        managed: -1,
      });
    const first = season("east");
    const second = season("west");
    const fixture = first.games[0];
    const game = start(first.teams[fixture.away], first.teams[fixture.home], fixture.seed, {
      ...quick,
      id: fixture.id,
    });
    await store.put("season:east", first);
    await store.put("slot:" + fixture.id, { ...slot, game, seasonId: first.id });
    const result = box(simulate(game));
    const advanced = finalize(first, result);
    await store.put("season:east", advanced);
    await store.put("season:west", second);
    await store.put("record:" + result.id, { box: result, seasonId: first.id, teams: game.teams });
    const ids = [result.id];
    // Cross the batch boundary, deliberately mixing primary-key and completion order.
    for (let i = 0; i < 25; i++) {
      const id = "match-" + i;
      const match = start(...slot.game.teams, id, { id, periodSeconds: 3, otSeconds: 2 });
      await store.put("record:" + id, {
        box: box(simulate(match)),
        seasonId: "",
        teams: match.teams,
        ...(i === 24 && { recoveredTime: 1 }),
      });
      if (i === 24) ids.push(id);
      else ids.unshift(id);
    }
    const { data } = await reviewProgress(file(await exportProgress(store.db)));
    expect(data.seasons).toEqual([second, advanced]);
    expect(data.slots).toEqual([slot]);
    expect(await store.db.items.findOne("slot:" + fixture.id).exec()).not.toBeNull();
    expect(data.history.map((r) => r.box.id)).toEqual(ids);
    const copy = await openStore(await stageProgress(data));
    try {
      expect(copy.error).toBe("");
      expect(copy.data.history.map((r) => r.box.id)).toEqual(ids);
      expect(copy.data.seasons).toEqual(data.seasons);
      expect((await reviewProgress(file(await exportProgress(copy.db)))).data).toEqual(data);
    } finally {
      await copy.db.remove();
    }
  } finally {
    await store.db.remove();
  }
});

it("rejects another sport, type or schema, damaged bytes and a valid envelope with invalid data", async () => {
  const data = { teams: [], slots: [], history: [], seasons: [] };
  for (const [change, code] of [
    [{ game: "legends" }, "game"],
    [{ kind: "team" }, "kind"],
    [{ schemaVersion: 2 }, "version"],
  ] as const) {
    const bytes = await encodeFile({ ...stamp, ...change, data });
    await expect(reviewProgress(file(bytes))).rejects.toMatchObject({ code });
  }
  const damaged = await encodeFile({ ...stamp, data });
  damaged[damaged.length - 1] ^= 1;
  await expect(reviewProgress(file(damaged))).rejects.toMatchObject({ code: "damaged" });
  const incomplete = await encodeFile({ ...stamp, data: { teams: [] } });
  await expect(reviewProgress(file(incomplete))).rejects.toThrow(/missing/i);
  const large = new Blob();
  Object.defineProperty(large, "size", { value: maxFileBytes + 1 });
  const read = vi.spyOn(large, "arrayBuffer");
  await expect(reviewProgress(large)).rejects.toThrow(/128/);
  expect(read).not.toHaveBeenCalled();
  expect(listLibraries()).toHaveLength(1);
});

const inconsistent: [string, (game: Game) => void, RegExp][] = [
  ["a simulation key inconsistent with its seed", (g) => g.key++, /seed key/i],
  ["reversed coaching decisions", (g) => g.commands.reverse(), /command order/i],
  ["a missing goal in a 0–1 game", (g) => g.goals.pop(), /goal log/i],
  [
    "a scorer with too many credited goals",
    (g) => (g.stats[g.goals[0].player].goals = 103),
    /goal log/i,
  ],
];

it.each(inconsistent)("rejects a newly encoded backup with %s", async (_, damage, issue) => {
  const teams = makeLeague();
  const game = start(teams[0], teams[1], "winter5", { id: "normal" });
  while (!game.goals.length && game.phase !== "final") step(game);
  expect(game.score).toEqual([0, 1]);
  expect(coach(game, 0, { strategy: "Protect" })).toBe(true);
  step(game);
  expect(coach(game, 0, { strategy: "Attack" })).toBe(true);
  const slot = { game, time: 1, label: "After the goal", seasonId: "" };
  const data: Library = { teams, seasons: [], slots: [slot], history: [] };
  const review = async () => reviewProgress(file(await encodeFile({ ...stamp, data })));
  expect((await review()).data.slots[0].game).toEqual(game);
  damage(game);
  // Re-encoding gives the changed payload a valid checksum. Hockey validation
  // must still catch the contradiction before it becomes a resumable save.
  await expect(review()).rejects.toThrow(issue);
  expect(listLibraries()).toHaveLength(1);
});

it("refuses a partial backup when an original row requires a newer app", async () => {
  const { store } = await original();
  try {
    const unknown = { id: "slot:future", v: 99, value: '{"keep":"original"}' };
    await store.db.items.insert(unknown);
    await expect(exportProgress(store.db)).rejects.toThrow(/unsupported/i);
    expect(await store.db.items.findOne(unknown.id).exec()).toMatchObject(unknown);
  } finally {
    await store.db.remove();
  }
});

it("keeps the original library active and unchanged if registering a verified copy exceeds quota", async () => {
  const { store, data } = await original();
  try {
    const before = listLibraries();
    const save = localStorage.setItem;
    const attempted = vi.fn();
    vi.spyOn(localStorage, "setItem").mockImplementation((key, value) => {
      if (key.includes("blipiticerestore")) {
        attempted();
        throw new DOMException("No room", "QuotaExceededError");
      }
      save(key, value);
    });
    await expect(stageProgress(data)).rejects.toMatchObject({ name: "QuotaExceededError" });
    expect(attempted).toHaveBeenCalledOnce();
    expect(listLibraries()).toEqual(before);
    expect(selectedLibrary()).toBe(originalLibrary);
    expect((await reviewProgress(file(await exportProgress(store.db)))).data).toEqual(data);
  } finally {
    await store.db.remove();
  }
});

it("abandons a partially written copy when IndexedDB fills up after the teams were saved", async () => {
  const { store, data, slot } = await original();
  try {
    let full = false;
    for (const method of ["add", "put"] as const) {
      const write = IDBObjectStore.prototype[method];
      vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (
        this: IDBObjectStore,
        value: unknown,
        key?: IDBValidKey,
      ) {
        if (
          this.transaction.db.name.includes("blipiticerestore") &&
          value &&
          typeof value === "object" &&
          "id" in value &&
          value.id === "slot:" + slot.game.id
        ) {
          full = true;
          throw new DOMException("Not enough space", "QuotaExceededError");
        }
        return write.call(this, value, key);
      });
    }
    await expect(stageProgress(data)).rejects.toThrow();
    expect(full).toBe(true);
    expect(listLibraries().map((library) => library.name)).toEqual([originalLibrary]);
    expect(selectedLibrary()).toBe(originalLibrary);
    expect((await reviewProgress(file(await exportProgress(store.db)))).data).toEqual(data);
  } finally {
    await store.db.remove();
  }
});
