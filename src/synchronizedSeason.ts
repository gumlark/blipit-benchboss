import type { RxCollection } from "rxdb";
import { finalize, type Season } from "@blipit/league";

type Row = { id: string; v: number; value: string };
// What this tab saw before its edit. Other tabs need not share this state.
type Before = Pick<Season, "id" | "name" | "managed">;
// Also serialize direct callers sharing one collection in environments
// without the cross-tab Web Locks API.
const localEnrollments = new WeakMap<RxCollection<Row>, Promise<Season>>();

export class SeasonConflict extends Error {
  constructor(message: string) {
    super(message + " Reload to see the saved season.");
    this.name = "SeasonConflict";
  }
}

// Persisted boxes are plain JSON. Their scores may tie across two simulations
// even when player totals differ, and property order has no sporting meaning.
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.hasOwn(b, key) &&
        same((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]),
    )
  );
}

export function mergeSeason(
  current: Season,
  previous: Before | undefined,
  proposed: Season,
): Season {
  if (
    current.id !== proposed.id ||
    (previous && previous.id !== current.id) ||
    current.franchise !== proposed.franchise ||
    current.year !== proposed.year ||
    current.seed !== proposed.seed ||
    current.days !== proposed.days ||
    current.qualifiers !== proposed.qualifiers ||
    current.teams.length !== proposed.teams.length ||
    current.teams.some(
      (team, i) =>
        team.id !== proposed.teams[i].id ||
        team.players.slice(0, 20).some((p, j) => p.id !== proposed.teams[i].players[j]?.id),
    )
  )
    throw new SeasonConflict("The frozen season or its dressed roster differs.");

  // Apply a rename only against the name it edited. A stale write cannot
  // release a claimed club, switch managers or edit a frozen roster.
  let next = current;
  if (previous && previous.name === current.name && proposed.name !== previous.name)
    next = { ...next, name: proposed.name };
  if (
    previous?.managed === -1 &&
    current.managed === -1 &&
    !current.champion &&
    proposed.managed >= 0
  )
    next = { ...next, managed: proposed.managed };

  const written = new Map(current.games.filter((f) => f.box).map((f) => [f.id, f.box]));
  const results = proposed.games.filter((f) => f.box).sort((a, b) => a.day - b.day);
  for (const f of results) {
    const result = f.box!;
    const existing = written.get(f.id);
    if (existing) {
      if (!same(existing, result))
        throw new SeasonConflict("A different result is already saved for game " + f.id + ".");
      continue;
    }
    // The canonical bracket can change after each result. Only finalize
    // against the fixtures it has actually unlocked, never a supplied winner.
    const fixture = next.games.find((g) => g.id === f.id);
    if (
      !fixture ||
      fixture.day !== f.day ||
      fixture.series !== f.series ||
      fixture.id !== result.id ||
      fixture.home !== f.home ||
      fixture.away !== f.away ||
      fixture.seed !== result.seed ||
      next.day !== fixture.day ||
      next.champion
    )
      throw new SeasonConflict("Game " + f.id + " is outside the saved schedule.");
    next = finalize(next, result);
    written.set(f.id, result);
  }
  return next;
}

/** Call from the storage queue with validated snapshots and the store's
 * version-aware row reader. Advance the local baseline only after success. */
export async function syncSeason(
  items: RxCollection<Row>,
  previous: Before | undefined,
  proposed: Season,
  read: (row: Row) => Season,
): Promise<Season> {
  const id = "season:" + proposed.id;
  const document = await items.findOne(id).exec();
  if (!document) {
    if (previous) throw new SeasonConflict("This season has been removed.");
    const row = { id, v: 1, value: JSON.stringify(proposed) };
    const first = read(row);
    const enroll = async () => {
      // Check fresh enrollment only. Historical leagues and existing saves
      // must remain usable even if an older build admitted two owners.
      if (!first.champion) {
        const query = items.find({ selector: { id: { $gte: "season:", $lt: "season;" } } });
        // A different tab's commit may still be in transit to RxDB's cache.
        const { documents } = await items.storageInstance.query(query.getPreparedQuery());
        for (const saved of documents) {
          if (saved.id === id) continue;
          let owner: Season;
          try {
            owner = read(saved);
          } catch {
            // The library keeps incompatible rows in place and isolates them.
            continue;
          }
          if (owner.champion) continue;
          const taken = first.teams.find((team) => owner.teams.some((t) => team.id === t.id));
          if (taken) throw new SeasonConflict(taken.name + " already plays in " + owner.name + ".");
        }
      }
      try {
        await items.insert(row);
        return first;
      } catch (cause) {
        // An insert racing another tab must not become an unconditional upsert.
        const winner = await items.findOne(id).exec();
        if (!winner) throw cause;
        return update(winner);
      }
    };
    const locks = globalThis.navigator?.locks;
    if (locks) return locks.request(items.database.name + ":enrollment", enroll);
    const running = localEnrollments.get(items);
    const next = running ? running.then(enroll, enroll) : enroll();
    localEnrollments.set(items, next);
    try {
      return await next;
    } finally {
      if (localEnrollments.get(items) === next) localEnrollments.delete(items);
    }
  }
  return update(document);

  async function update(doc: NonNullable<typeof document>) {
    // RxDB invokes this again with the winning revision after a write conflict.
    const merged = await doc.incrementalModify((row) => {
      if (row._deleted) throw new SeasonConflict("This season has been removed.");
      const current = read(row);
      const next = mergeSeason(current, previous, proposed);
      if (next === current) return row;
      return { ...row, value: JSON.stringify(next) };
    });
    return read(merged);
  }
}
