import "fake-indexeddb/auto";
import { afterEach, expect, it, vi } from "vitest";
import { makeLeague, createSeason, finalize } from "@blipit/league";
import { start, box, step, simulate } from "@blipit/engine";
import { openStore, type Slot } from "./store";
import {
  activate,
  keepProgress,
  releaseInfo,
  releaseNotes,
  RecoveryBoundary,
  refreshShell,
} from "./Updates";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("requires a complete release identity and never invents a version", () => {
  const version = "0.4.0",
    sha = "a".repeat(40);
  for (const value of [
    null,
    { version },
    { sha },
    { version: "latest", sha },
    { version, sha: "1234567" },
  ])
    expect(releaseInfo(value)).toBeNull();
  expect(releaseInfo({ version, sha })).toEqual({ version, sha });
  expect(
    RecoveryBoundary.getDerivedStateFromError(
      new Error("Failed to fetch dynamically imported module"),
    ).chunk,
  ).toBe(true);
  expect(RecoveryBoundary.getDerivedStateFromError(new Error("Storage failed")).chunk).toBe(false);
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

function waiting() {
  return Object.assign(new EventTarget(), {
    state: "installed" as ServiceWorkerState,
    postMessage: vi.fn(),
  });
}

it("waits for the requested worker to activate, including activation from another tab", async () => {
  const worker = waiting();
  const result = activate(worker as unknown as ServiceWorker);
  expect(worker.postMessage).toHaveBeenCalledWith("activate");
  worker.state = "activated";
  worker.dispatchEvent(new Event("statechange"));
  await expect(result).resolves.toBeUndefined();
  await expect(activate(worker as unknown as ServiceWorker)).resolves.toBeUndefined();
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
});

it("rejects outdated workers and removes a timed-out listener", async () => {
  vi.useFakeTimers();
  const worker = waiting();
  const remove = vi.spyOn(worker, "removeEventListener");
  const activation = activate(worker as unknown as ServiceWorker);
  vi.advanceTimersByTime(15000);
  await expect(activation).rejects.toThrow("could not be activated");
  expect(remove).toHaveBeenCalledOnce();
  worker.state = "redundant";
  await expect(activate(worker as unknown as ServiceWorker)).rejects.toThrow(
    "could not be activated",
  );
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
});

it("refreshes only a verified matching shell, preserving offline downloads and user data", async () => {
  const origin = "https://hockey.example";
  const entry = { url: origin + "/index.html?__WB_REVISION__=app" };
  const shell = {
    keys: async () => [
      entry,
      { url: origin + "/assets/arena.js" },
      { url: origin + "/voices/sprite.mp3" },
      { url: "https://other.example/index.html" },
    ],
    put: vi.fn(),
  };
  const caches = { has: async () => true, open: vi.fn(async () => shell) };
  const registration = {
    active: { scriptURL: origin + "/sw.js" },
    scope: origin + "/",
    update: vi.fn(),
  };
  const navigator = { onLine: false, serviceWorker: { getRegistration: async () => registration } };
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal("window", { caches });
  vi.stubGlobal("location", { origin });
  vi.stubGlobal("caches", caches);
  vi.stubGlobal("document", {
    querySelector: () => ({ src: origin + "/assets/index-current.js" }),
  });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(refreshShell()).rejects.toThrow("Offline");
  expect(fetch).not.toHaveBeenCalled();
  navigator.onLine = true;
  fetch.mockResolvedValueOnce(new Response("error", { status: 503 }));
  await expect(refreshShell()).rejects.toThrow("No replacement");
  const html = (build: string) =>
    new Response('<script type="module" src="/assets/index-' + build + '.js"></script>', {
      headers: { "Content-Type": "text/html" },
    });
  fetch.mockResolvedValueOnce(html("future"));
  await refreshShell();
  expect(caches.open).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(html("current"));
  await refreshShell();
  expect(caches.open).toHaveBeenCalledWith("workbox-precache-v2-" + registration.scope);
  expect(shell.put).toHaveBeenCalledTimes(1);
  expect(shell.put).toHaveBeenCalledWith(entry, expect.any(Response));
});

it("shows only bullet text for the waiting version, with no invented changes", () => {
  const versions = [
    { version: "2.0.0", notes: ["Later release"] },
    {
      version: "1.2.0",
      notes: ["Watch from the glass", "", false, "Watch from the glass", "View line changes"],
    },
  ];
  expect(releaseNotes(versions, "1.2.0")).toEqual(["Watch from the glass", "View line changes"]);
  expect(releaseNotes(versions, "1.1.0")).toEqual([]);
  expect(releaseNotes({}, "1.2.0")).toEqual([]);
});
