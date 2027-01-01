import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { makeLeague, createSeason, finalize } from "@blipit/league";
import { start, box, step, simulate } from "@blipit/engine";
import { openStore, type Slot } from "./store";
import { keepProgress } from "./Updates";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("waits for the exact active snapshot and refuses failed and stale saves", async () => {
  const store = await openStore("iceupdatelive");
  try {
    const [away, home] = makeLeague();
    const slot: Slot = {
      game: start(away, home, "winter0"),
      label: "Night",
      time: 1,
      seasonId: "",
    };
    const key = "slot:" + slot.game.id;
    const save = vi.fn(async (s: Slot, explicit: boolean) => {
      expect(explicit).toBe(true);
      await store.put(key, s);
      return true;
    });
    expect(await keepProgress({ store, slot, save })).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    step(slot.game);
    expect(await keepProgress({ store, slot, save: async () => false })).toBe(false);
    expect(await keepProgress({ store, slot, save: async () => true })).toBe(false);
    expect(await keepProgress({ store, slot, save })).toBe(true);
    await expect(
      keepProgress({
        store,
        slot,
        save: async () => {
          throw Error("Quota");
        },
      }),
    ).rejects.toThrow("Quota");
    await expect(
      keepProgress({
        store: {
          ...store,
          flush: async () => {
            throw Error("Pending write");
          },
        },
        save,
      }),
    ).rejects.toThrow("Pending write");
  } finally {
    await store.db.remove();
  }
});

it("refuses a finished exhibition if only the career entry or an earlier slot survived", async () => {
  const store = await openStore("iceupdateexhibition");
  try {
    const [away, home] = makeLeague();
    const slot: Slot = {
      game: start(away, home, "night", { periodSeconds: 30, otSeconds: 10 }),
      label: "Night",
      time: 1,
      seasonId: "",
    };
    const save = vi.fn(async () => true);
    const key = "slot:" + slot.game.id;
    await store.put(key, slot);
    simulate(slot.game);
    const result = box(slot.game);
    await store.put("record:" + result.id, { box: result, teams: slot.game.teams, seasonId: "" });
    expect(await keepProgress({ store, slot, save })).toBe(false);
    await store.put(key, slot);
    expect(await keepProgress({ store, slot, save })).toBe(true);
    await store.put("record:" + result.id);
    expect(await keepProgress({ store, slot, save })).toBe(false);
    await store.put("record:" + result.id, { box: result, teams: slot.game.teams, seasonId: "" });
    await store.put(key);
    expect(await keepProgress({ store, slot, save })).toBe(false);
    expect(save).not.toHaveBeenCalled();
  } finally {
    await store.db.remove();
  }
});

it("requires a matching fixture for both a live league game and its career result", async () => {
  const store = await openStore("iceupdatefinal");
  try {
    const season = createSeason({
      id: "cup",
      seed: "cup",
      name: "Cup",
      teams: makeLeague("cup", 8),
      days: 14,
      qualifiers: 4,
      managed: -1,
    });
    const game = season.games[0];
    const slot: Slot = {
      game: start(season.teams[game.away], season.teams[game.home], game.seed, {
        id: game.id,
        periodSeconds: 30,
        otSeconds: 10,
      }),
      seasonId: season.id,
      label: "Night",
      time: 1,
    };
    const save = vi.fn(async () => {
      await store.put("slot:" + game.id, slot);
      return true;
    });
    expect(await keepProgress({ store, slot, save })).toBe(false);
    await store.put("season:" + season.id, season);
    expect(await keepProgress({ store, slot, save })).toBe(true);
    const prior = structuredClone(slot);
    simulate(slot.game);
    expect(await keepProgress({ store, slot, save })).toBe(false);
    const result = box(slot.game);
    await store.put("season:" + season.id, finalize(season, result));
    expect(await keepProgress({ store, slot: prior, save: async () => true })).toBe(false);
    await store.put("slot:" + game.id);
    save.mockClear();
    expect(await keepProgress({ store, slot, save })).toBe(false);
    await store.put("record:" + game.id, {
      teams: slot.game.teams,
      seasonId: season.id,
      box: result,
    });
    expect(await keepProgress({ store, slot, save })).toBe(true);
    slot.game.stats[0].hits++;
    expect(await keepProgress({ store, slot, save })).toBe(false);
    slot.game.stats[0].hits--;
    await store.put("season:" + season.id);
    expect(await keepProgress({ store, slot, save })).toBe(false);
    expect(await store.db.items.findOne("slot:" + game.id).exec()).toBeNull();
    expect(save).not.toHaveBeenCalled();
  } finally {
    await store.db.remove();
  }
});
