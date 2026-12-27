import type { RxCollection, RxDocument } from "rxdb";
import type { Team } from "@blipit/league";
import type { Slot } from "./store";
import { same } from "./synchronizedSeason";

type Row = { id: string; v: number; value: string };

export class LibraryConflict extends Error {
  constructor(message: string) {
    super(message + " Reload to see what’s saved on this device.");
    this.name = "LibraryConflict";
  }
}

function conflict(error: unknown) {
  return error != null && typeof error === "object" && "code" in error && error.code === "CONFLICT";
}

// Apply only the club changes this tab intended. A team revision is a useful
// hint, but older saves can have an empty one. Compare full roster contents.
export function mergeTeams(current: Team[], previous: Team[], proposed: Team[]): Team[] {
  const before = new Map(previous.map((t) => [t.id, t]));
  const after = new Map(proposed.map((t) => [t.id, t]));
  const saved = new Map(current.map((t) => [t.id, t]));
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const from = before.get(id);
    const to = after.get(id);
    const now = saved.get(id);
    if (same(from, to) || same(now, to)) continue;
    if (!same(now, from))
      throw new LibraryConflict(
        "Another tab changed or removed this team. Your edit wasn’t saved.",
      );
    if (to) saved.set(id, to);
    else saved.delete(id);
  }
  // Preserve the editor's ordering and any additions made in another tab.
  const result = [
    ...proposed.flatMap(({ id }) => saved.get(id) ?? []),
    ...current.filter(({ id }) => saved.has(id) && !after.has(id)),
  ];
  const names = new Set<string>();
  for (const team of result) {
    const name = team.name.trim().toLowerCase();
    if (names.has(name)) throw new LibraryConflict("A team with this name already exists.");
    names.add(name);
  }
  return result;
}

export async function syncTeams(
  items: RxCollection<Row>,
  previous: Team[] | undefined,
  proposed: Team[],
  read: (row: Row) => Team[],
): Promise<Team[]> {
  let doc = await items.findOne("teams").exec();
  if (!doc) {
    if (previous) throw new LibraryConflict("The saved team list has been removed.");
    try {
      await items.insert({ id: "teams", v: 1, value: JSON.stringify(proposed) });
      return proposed;
    } catch (error) {
      if (!conflict(error)) throw error;
      doc = await items.findOne("teams").exec();
      if (!doc) throw new LibraryConflict("The saved team list changed.");
    }
  }
  const merged = await doc.incrementalModify((row) => {
    if (row._deleted) throw new LibraryConflict("The saved team list has been removed.");
    const teams = mergeTeams(read(row), previous ?? [], proposed);
    return { ...row, value: JSON.stringify(teams) };
  });
  return read(merged);
}

export async function removeTeams(
  items: RxCollection<Row>,
  previous: Team[] | undefined,
  read: (row: Row) => Team[],
) {
  const doc = await items.findOne("teams").exec();
  if (!doc) return;
  const changed = () =>
    new LibraryConflict("Another tab changed the team list. It wasn’t removed.");
  if (!same(read(doc), previous)) throw changed();
  try {
    await doc.remove();
  } catch (error) {
    if (!conflict(error)) throw error;
    throw changed();
  }
}

// Retain the immutable RxDocument this tab actually opened. A single patch
// or removal must match its revision on disk. Never retry an autosave on a
// newer revision, even when the two benches made choices on the same tick.
export type Exhibition = {
  doc: RxDocument<Row>;
  tick: number;
  commands: Slot["game"]["commands"];
  final: boolean;
  gameId: string;
};
export function exhibition(doc: RxDocument<Row>, { game }: Slot): Exhibition {
  return {
    doc,
    tick: game.tick,
    commands: structuredClone(game.commands),
    final: game.phase === "final",
    gameId: game.id,
  };
}

export async function saveExhibition(
  items: RxCollection<Row>,
  previous: Exhibition | null | undefined,
  row: Row,
  slot: Slot,
) {
  if (previous === null) throw new LibraryConflict("This saved game has been deleted.");
  const { game } = slot;
  if (
    previous &&
    (previous.gameId !== game.id ||
      previous.tick > game.tick ||
      previous.commands.some((choice, i) => !same(choice, game.commands[i])) ||
      (previous.final && game.phase !== "final"))
  )
    throw new LibraryConflict("This save has already advanced.");
  try {
    const doc = previous ? await previous.doc.patch({ value: row.value }) : await items.insert(row);
    return exhibition(doc, slot);
  } catch (error) {
    if (!conflict(error)) throw error;
    throw new LibraryConflict("Another tab changed or deleted this game. Progress wasn’t saved.");
  }
}

export async function removeExhibition(previous: Exhibition) {
  try {
    await previous.doc.remove();
  } catch (error) {
    if (!conflict(error)) throw error;
    throw new LibraryConflict("Another tab changed or deleted this game. The save wasn’t removed.");
  }
}

export const exhibitionLimit = 3;

// All tabs share these three places. A storage read inside the lock sees
// commits even when RxDB's multi-instance notification has not arrived yet.
export async function createExhibition(
  items: RxCollection<Row>,
  row: Row,
  slot: Slot,
  read: (row: Row) => Slot,
  replacing?: Exhibition,
) {
  const create = async () => {
    const query = items.find({ selector: { id: { $gte: "slot:", $lt: "slot;" } } });
    const { documents } = await items.storageInstance.query(query.getPreparedQuery());
    const slots = documents
      .flatMap((doc) => {
        try {
          const saved = read(doc);
          return saved.seasonId ? [] : [{ id: doc.id, revision: doc._rev, time: saved.time }];
        } catch {
          // Retain unreadable rows. Never offer them for replacement.
          return [];
        }
      })
      .sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    if (slots.length > exhibitionLimit)
      throw new LibraryConflict(
        "More than three exhibitions are stored. Delete an unwanted game from Saves first.",
      );
    if (
      replacing
        ? slots.length !== exhibitionLimit ||
          slots[0].id !== replacing.doc.primary ||
          slots[0].revision !== replacing.doc.revision
        : slots.length >= exhibitionLimit
    )
      throw new LibraryConflict("The list of saved games changed. Your new game has not started.");

    // Insert first so running out of space leaves every existing game intact.
    const created = await saveExhibition(items, undefined, row, slot);
    if (replacing) {
      try {
        await removeExhibition(replacing);
      } catch (error) {
        // A concurrent edit wins. Roll back only the exact revision we created.
        try {
          await removeExhibition(created);
        } catch {
          throw new LibraryConflict(
            "Could not finish replacing a save. Check both games in Saves.",
          );
        }
        throw error;
      }
    }
    return created;
  };
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(items.database.name + ":exhibitions", create) : create();
}
