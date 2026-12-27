import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { createSeason, lock, makeLeague, type Team } from "@blipit/league";
import { coach, simulate, start, step } from "@blipit/engine";
import { decode, openStore, type Slot } from "./store";
import { LibraryConflict, syncTeams } from "./synchronizedLibrary";

function exhibition(id: string): Slot {
  const [away, home] = makeLeague("Independent");
  return {
    game: start(away, home, "draft", { id, periodSeconds: 20, otSeconds: 10, managed: 0 }),
    seasonId: "",
    label: "Opening",
    time: 1,
  };
}
const edit = (team: Team, city: string) => lock({ ...team, city }, team);
const read = (row: Parameters<typeof decode>[0]) => decode(row) as Team[];
type Store = Awaited<ReturnType<typeof openStore>>;
const slotRow = (slot: Slot) => ({ id: "slot:" + slot.game.id, v: 1, value: JSON.stringify(slot) });
async function fillExhibitions(store: Store) {
  for (const [index, id] of ["oldest", "middle", "latest"].entries())
    await store.put("slot:" + id, { ...exhibition(id), time: index + 1 });
}
async function versions(store: Store) {
  const rows = await store.db.items.find().exec();
  return rows.map(({ id, revision, value }) => ({ id, revision, value }));
}

it("a failed insert or aborted replacement leaves all three original revisions intact", async () => {
  const store = await openStore("iceabortreplace");
  const items = store.db.items;
  try {
    await fillExhibitions(store);
    const before = await versions(store);
    const full = new Error("No space");
    const write = vi.spyOn(items.storageInstance, "bulkWrite").mockRejectedValueOnce(full);
    await expect(store.put("slot:full", exhibition("full"), "oldest")).rejects.toBe(full);
    write.mockRestore();
    expect(await versions(store)).toEqual(before);

    const abort = new Error("Removal interrupted");
    const attempted: string[] = [];
    items.preRemove((row) => {
      attempted.push(row.id);
      if (attempted.length === 1) throw abort;
    }, false);
    await expect(store.put("slot:new", exhibition("new"), "oldest")).rejects.toBe(abort);
    expect(attempted).toEqual(["slot:oldest", "slot:new"]);
    expect(await versions(store)).toEqual(before);
    await store.put("slot:retry", exhibition("retry"), "oldest");
    expect(await items.findOne("slot:oldest").exec()).toBeNull();
    await expect(store.put("slot:oldest", exhibition("oldest"))).rejects.toThrow(/deleted/);
    expect(await versions(store)).toHaveLength(3);
  } finally {
    await store.db.remove();
  }
});

it("rolls back a fourth save if a peer advances the original between insert and removal", async () => {
  const store = await openStore("icepeerreplace");
  const items = store.db.items;
  try {
    await fillExhibitions(store);
    const before = await versions(store);
    const peer = exhibition("oldest");
    step(peer.game);
    items.preRemove(async (row, doc) => {
      if (row.id === "slot:oldest") await doc.patch({ value: JSON.stringify(peer) });
    }, false);
    await expect(store.put("slot:fourth", exhibition("fourth"), "oldest")).rejects.toThrow(
      LibraryConflict,
    );
    expect(await items.findOne("slot:fourth").exec()).toBeNull();
    expect(decode(await items.findOne("slot:oldest").exec(true))).toEqual(peer);
    const unchanged = before.filter((row) => row.id !== "slot:oldest");
    expect(await versions(store)).toEqual(expect.arrayContaining(unchanged));
  } finally {
    await store.db.remove();
  }
});

it("preserves a peer edit of the new slot if rollback cannot remove its original revision", async () => {
  const store = await openStore("icechangedrollback");
  const items = store.db.items;
  try {
    await fillExhibitions(store);
    const before = await versions(store);
    const peer = { ...exhibition("new"), label: "In use elsewhere" };
    items.preRemove(async (row) => {
      if (row.id !== "slot:oldest") return;
      const fresh = await items.findOne("slot:new").exec(true);
      await fresh.patch({ value: JSON.stringify(peer) });
      throw new Error("Could not remove the old game");
    }, false);
    await expect(store.put("slot:new", exhibition("new"), "oldest")).rejects.toThrow(
      /check both games/i,
    );
    expect(await versions(store)).toEqual(expect.arrayContaining(before));
    expect(decode(await items.findOne("slot:new").exec(true))).toEqual(peer);
  } finally {
    await store.db.remove();
  }
});

it("requires an explicit deletion to resolve an older over-capacity library", async () => {
  const first = await openStore("iceoverflow");
  await fillExhibitions(first);
  await first.db.items.insert(slotRow({ ...exhibition("extra"), time: 4 }));
  await first.db.close();
  const store = await openStore("iceoverflow");
  try {
    expect(store.data.slots).toHaveLength(4);
    const before = await versions(store);
    await expect(store.put("slot:new", exhibition("new"))).rejects.toThrow(
      /delete an unwanted game/i,
    );
    await expect(store.put("slot:new", exhibition("new"), "oldest")).rejects.toThrow(
      /delete an unwanted game/i,
    );
    expect(await versions(store)).toEqual(before);
    // Existing games still accept checkpoints and voluntary removals.
    await store.put("slot:extra", { ...exhibition("extra"), label: "Still playing", time: 5 });
    await store.put("slot:middle");
    await store.put("slot:new", exhibition("new"), "oldest");
    expect((await versions(store)).map((row) => row.id).sort()).toEqual([
      "slot:extra",
      "slot:latest",
      "slot:new",
    ]);
  } finally {
    await store.db.remove();
  }
});

it("excludes league checkpoints from both capacity and replacement candidates", async () => {
  const store = await openStore("iceleaguecapacity");
  try {
    const season = createSeason({
      id: "cup",
      name: "Cup",
      teams: makeLeague("cup", 8),
      seed: "cup",
      managed: -1,
      days: 14,
      qualifiers: 4,
    });
    const f = season.games[0];
    const game = start(season.teams[f.away], season.teams[f.home], f.seed, { id: f.id });
    const key = "slot:" + f.id;
    const live = { seasonId: season.id, game, label: "Older league game", time: 0 };
    await store.put("season:cup", season);
    await store.put(key, live);
    await fillExhibitions(store);
    await expect(store.put("slot:new", exhibition("new"), f.id)).rejects.toThrow(LibraryConflict);
    await expect(store.put("slot:new", exhibition("new"), "latest")).rejects.toThrow(
      LibraryConflict,
    );
    await store.put("slot:new", exhibition("new"), "oldest");
    expect(decode(await store.db.items.findOne(key).exec(true))).toEqual(live);
    expect(await store.db.items.findOne("slot:oldest").exec()).toBeNull();
    expect(await store.db.items.findOne("slot:new").exec()).not.toBeNull();
  } finally {
    await store.db.remove();
  }
});

it("loads a legacy game only under its own slot key and preserves mismatched rows in place", async () => {
  const first = await openStore("iceslotkeys");
  const slot = exhibition("7145dbbc-21a0-4f1e-b48b-d506225eb186");
  slot.game.version = 1;
  const key = "slot:" + slot.game.id;
  const wrong = { id: "slot:other", v: 1, value: JSON.stringify(slot) };
  await expect(first.put(wrong.id, slot)).rejects.toThrow(/incompatible/i);
  await first.db.items.insert(wrong);
  await first.put(key, slot);
  await first.db.close();
  const store = await openStore("iceslotkeys");
  try {
    expect(store.error).toMatch(/incompatible/i);
    expect(store.data.slots).toEqual([slot]);
    await expect(store.put(wrong.id)).rejects.toThrow(/incompatible/i);
    const saved = store.data.slots[0];
    step(saved.game);
    await store.put(key, saved);
    expect(decode(await store.db.items.findOne(key).exec(true))).toEqual(saved);
    await store.put(key);
    expect(await store.db.items.findOne(wrong.id).exec()).toMatchObject(wrong);
  } finally {
    await store.db.remove();
  }
});

it("never deletes or reclassifies a slot created after this tab opened", async () => {
  const store = await openStore("iceuntrackedslot");
  const slot = exhibition("new");
  const key = "slot:new";
  try {
    const latest = { id: key, v: 1, value: JSON.stringify(slot) };
    await store.db.items.insert(latest);
    await expect(store.put(key)).rejects.toThrow(LibraryConflict);
    await expect(store.put(key, { ...slot, seasonId: "cup" })).rejects.toThrow(LibraryConflict);
    expect(await store.db.items.findOne(key).exec()).toMatchObject(latest);
    // Failed initial writes can still be discarded locally.
    await store.put("slot:local");
    await expect(store.put("slot:local", exhibition("local"))).rejects.toThrow(/deleted/);
  } finally {
    await store.db.remove();
  }
});

it("allows league checkpoints and cleanup only for the opened fixture revision", async () => {
  const first = await openStore("iceleaguecheckpoint");
  const season = createSeason({
    id: "cup",
    name: "Cup",
    teams: makeLeague("cup", 8),
    seed: "cup",
    managed: -1,
    days: 14,
    qualifiers: 4,
  });
  const f = season.games[0];
  const game = start(season.teams[f.away], season.teams[f.home], f.seed, { id: f.id });
  const key = "slot:" + f.id;
  await first.put("season:cup", season);
  await first.put(key, { seasonId: season.id, game, label: "League", time: 1 });
  await first.db.close();
  const store = await openStore("iceleaguecheckpoint");
  try {
    const saved = store.data.slots[0];
    expect(saved.game).toEqual(game);
    await expect(store.put(key, { ...saved, seasonId: "" })).rejects.toThrow(LibraryConflict);
    step(saved.game);
    await store.put(key, saved);
    const latest = await store.db.items.findOne(key).exec(true);
    expect(decode(latest)).toEqual(saved);
    await latest.patch({ value: JSON.stringify({ ...saved, time: 2 }) });
    await expect(store.put(key)).rejects.toThrow(LibraryConflict);
    await expect(store.put(key, saved)).rejects.toThrow(LibraryConflict);
  } finally {
    await store.db.close();
  }
  const refreshed = await openStore("iceleaguecheckpoint");
  try {
    expect(refreshed.data.slots[0].time).toBe(2);
    await refreshed.put("season:cup");
    await refreshed.put(key);
    expect(await refreshed.db.items.findOne(key).exec()).toBeNull();
    await expect(refreshed.put(key, refreshed.data.slots[0])).rejects.toThrow(/deleted/);
  } finally {
    await refreshed.db.remove();
  }
});

it("merges independent clubs, deletions and additions against the current RxDB revision", async () => {
  const store = await openStore("icedistinctclubs");
  const items = store.db.items;
  const [a, b, removed, added] = makeLeague("parallel", 4);
  const original = [a, b, removed];
  try {
    await store.put("teams", original);
    const peerA = edit(a, "Montreal");
    const localB = edit(b, "Quebec");
    await syncTeams(items, original, [peerA, b, added], read);
    await store.put("teams", [localB, a, removed]);
    expect(store.savedTeams()).toEqual([localB, peerA, added]);
    const copy = store.savedTeams();
    copy[0].name = "In progress";
    expect(store.savedTeams()[0].name).toBe(localB.name);
    await store.put("teams", [peerA, added]);
    expect(store.savedTeams()).toEqual([peerA, added]);
  } finally {
    await store.db.close();
  }
  const reopened = await openStore("icedistinctclubs");
  try {
    expect(reopened.data.teams).toEqual([edit(a, "Montreal"), added]);
    expect(reopened.savedTeams()).toEqual(reopened.data.teams);
  } finally {
    await reopened.db.remove();
  }
});

it("refuses stale edits and deletion of a changed club without applying any other edits", async () => {
  const store = await openStore("icedisputedclubs");
  const items = store.db.items;
  const [a, b] = makeLeague();
  try {
    await store.put("teams", [a, b]);
    const changed = edit(a, "Winnipeg");
    await syncTeams(items, [a, b], [changed, b], read);
    await expect(store.put("teams", [edit(b, "Halifax"), edit(a, "Toronto")])).rejects.toThrow(
      LibraryConflict,
    );
    await expect(store.put("teams", [b])).rejects.toMatchObject({ name: "LibraryConflict" });
    await expect(store.put("teams")).rejects.toThrow(LibraryConflict);
    expect(store.savedTeams()).toEqual([a, b]);
    expect(read(await items.findOne("teams").exec(true))).toEqual([changed, b]);
    await syncTeams(items, [changed, b], [b], read);
    await expect(store.put("teams", [edit(a, "Halifax"), b])).rejects.toThrow(/removed/);
    await store.put("teams", [a, edit(b, "Toronto")]);
    expect(store.savedTeams()).toEqual([edit(b, "Toronto")]);
    await store.put("teams");
    expect(store.savedTeams()).toEqual([]);
    expect(await items.findOne("teams").exec()).toBeNull();
  } finally {
    await store.db.remove();
  }
});

it("keeps additions from concurrent first writers and never rewrites a newer schema", async () => {
  const store = await openStore("iceclubadditions");
  const items = store.db.items;
  const [a, b] = makeLeague();
  try {
    await Promise.all([
      syncTeams(items, undefined, [a], read),
      syncTeams(items, undefined, [b], read),
    ]);
    const doc = await items.findOne("teams").exec(true);
    expect(read(doc)).toEqual(expect.arrayContaining([a, b]));
    const sameName = { ...makeLeague("collision")[0], name: a.name.toUpperCase() };
    await expect(store.put("teams", [sameName])).rejects.toThrow(/name/);
    await doc.patch({ v: 2, value: "future" });
    await expect(store.put("teams", [a])).rejects.toThrow(/unsupported/i);
    expect(await items.findOne("teams").exec()).toMatchObject({ v: 2, value: "future" });
  } finally {
    await store.db.remove();
  }
});

it("rejects divergent coaching histories in one tab even at the same clock", async () => {
  const store = await openStore("icebench");
  const slot = exhibition("coach");
  const key = "slot:coach";
  try {
    const old = structuredClone(slot);
    expect(coach(slot.game, 0, { pressure: 90 })).toBe(true);
    await store.put(key, slot);
    expect(coach(old.game, 0, { pressure: 12 })).toBe(true);
    await expect(store.put(key, old)).rejects.toThrow(LibraryConflict);
    expect(coach(slot.game, 0, { pressure: 34 })).toBe(true);
    await store.put(key, slot);
    expect(decode(await store.db.items.findOne(key).exec(true))).toEqual(slot);
  } finally {
    await store.db.remove();
  }
});

it("retains a competing same-tick command over a stale autosave or deletion", async () => {
  const store = await openStore("icecompetingcommand");
  const items = store.db.items;
  const slot = exhibition("decision");
  const key = "slot:decision";
  try {
    await store.put(key, slot);
    const peer = structuredClone(slot);
    expect(coach(peer.game, 0, { pressure: 80 })).toBe(true);
    expect(coach(slot.game, 0, { pressure: 27 })).toBe(true);
    const doc = await items.findOne(key).exec(true);
    await doc.patch({ value: JSON.stringify(peer) });
    await expect(store.put(key, slot)).rejects.toThrow(LibraryConflict);
    step(slot.game);
    await expect(store.put(key, slot)).rejects.toThrow(LibraryConflict);
    await expect(store.put(key)).rejects.toThrow(LibraryConflict);
    expect(decode(await items.findOne(key).exec(true))).toEqual(peer);
  } finally {
    await store.db.remove();
  }
});

it("rejects rewinds, permits a deliberate final rename and prevents resurrection after deletion", async () => {
  const store = await openStore("icerewind");
  const slot = exhibition("rink");
  const key = "slot:rink";
  try {
    const opening = structuredClone(slot);
    await store.put(key, slot);
    step(slot.game);
    await store.put(key, slot);
    await expect(store.put(key, opening)).rejects.toThrow(/advanced/);
    simulate(slot.game);
    await store.put(key, slot);
    await store.put(key, { ...slot, label: "Final" });
    expect(decode(await store.db.items.findOne(key).exec(true))).toMatchObject({ label: "Final" });
    const remove = store.put(key);
    const stray = store.put(key, slot);
    await remove;
    await expect(stray).rejects.toThrow(/deleted/);
    expect(await store.db.items.findOne(key).exec()).toBeNull();
    await store.put("slot:fresh", exhibition("fresh"));
    await store.flush();
  } finally {
    await store.db.remove();
  }
});

it("refuses a late page-hide write after another tab removes a reopened save", async () => {
  const first = await openStore("icedeletedslot");
  const key = "slot:old";
  await first.put(key, exhibition("old"));
  await first.db.close();
  const store = await openStore("icedeletedslot");
  try {
    const slot = store.data.slots[0];
    await store.db.items.findOne(key).remove();
    step(slot.game);
    await expect(store.put(key, slot)).rejects.toThrow(LibraryConflict);
    expect(await store.db.items.findOne(key).exec()).toBeNull();
  } finally {
    await store.db.remove();
  }
});

it("propagates non-conflict write failures and retries from the last committed revision", async () => {
  const store = await openStore("icequotaslot");
  const slot = exhibition("room");
  const key = "slot:room";
  try {
    await store.put(key, slot);
    const failure = new Error("No space");
    const write = vi
      .spyOn(store.db.items.storageInstance, "bulkWrite")
      .mockRejectedValueOnce(failure);
    await expect(store.put(key, { ...slot, label: "Lost" })).rejects.toBe(failure);
    write.mockRestore();
    await store.put(key, { ...slot, label: "Retry" });
    expect(decode(await store.db.items.findOne(key).exec(true))).toMatchObject({ label: "Retry" });
  } finally {
    await store.db.remove();
  }
});
