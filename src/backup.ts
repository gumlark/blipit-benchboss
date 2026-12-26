import { decodeFile, encodeFile, maxFileBytes } from "@gumlark/blipit-saves";
import { validateBackup } from "./backupData";
import { registerLibrary } from "./librarySelection";
import { recordTime } from "./recoverHistory";
import { openItems, readRow, type Library } from "./store";
import { same } from "./synchronizedSeason";

type Database = Awaited<ReturnType<typeof openItems>>;
const stamp = { game: "dynasty", kind: "progress", schemaVersion: 1 } as const;

// Only game data travels. Preferences, notifications, browser caches and editor drafts
// belong to this device. Preserve the logical order, not RxDB internals or timestamps.
async function snapshot(db: Database, exporting: boolean): Promise<Library> {
  const data: Library = { teams: [], slots: [], seasons: [], history: [] };
  const times = new Map<string, number>();
  let hasTeams = false;
  for (const row of await db.items.find().exec()) {
    const entry = readRow(row);
    switch (entry.kind) {
      case "teams":
        data.teams = entry.data;
        hasTeams = true;
        break;
      case "season":
        data.seasons.push(entry.data);
        times.set(row.id, row.toJSON(true)._meta.lwt);
        break;
      case "record": {
        const { box, teams, seasonId } = entry.data;
        data.history.push({ box, teams, seasonId });
        times.set(row.id, recordTime(entry.data, row.toJSON(true)._meta.lwt));
        break;
      }
      case "slot":
        data.slots.push(entry.data);
        break;
    }
  }
  if (!hasTeams) throw Error("The team library is missing. No backup was made.");
  data.seasons.sort((a, b) => times.get("season:" + b.id)! - times.get("season:" + a.id)!);
  data.history.sort((a, b) => times.get("record:" + b.box.id)! - times.get("record:" + a.box.id)!);
  data.slots.sort((a, b) => b.time - a.time || b.game.id.localeCompare(a.game.id));
  if (exporting) {
    // Like openStore, exclude stale checkpoints after a completed or abandoned
    // season game. Never discard a row from the original database.
    const pending = new Map(
      data.seasons.map((s) => [s.id, new Set(s.games.filter((g) => !g.box).map((g) => g.id))]),
    );
    data.slots = data.slots.filter((s) => !s.seasonId || pending.get(s.seasonId)?.has(s.game.id));
  }
  return validateBackup(data);
}

export async function exportProgress(db: Database) {
  const data = await snapshot(db, true);
  return encodeFile({ ...stamp, data });
}

export async function reviewProgress(file: Blob) {
  if (file.size > maxFileBytes) throw Error("This file exceeds the 128 MB backup limit.");
  const { created, data } = await decodeFile(await file.arrayBuffer(), stamp);
  return { created, data: validateBackup(data) };
}

const row = (id: string, data: unknown) => ({ id, v: 1, value: JSON.stringify(data) });

// A successful import is a separate library. Only publish the name after a
// close and a fresh, exact read. A failed write cannot touch a saved game.
export async function stageProgress(input: Library) {
  const data = validateBackup(input);
  const name = "blipiticerestore" + crypto.randomUUID().replaceAll("-", "");
  let db = await openItems(name);
  let ours = false;
  try {
    if (await db.items.findOne().exec()) throw Error("Cannot reuse an existing library.");
    ours = true;
    await db.items.insert(row("teams", data.teams));
    for (const season of data.seasons.slice().reverse())
      await db.items.insert(row("season:" + season.id, season));
    for (const slot of data.slots) await db.items.insert(row("slot:" + slot.game.id, slot));

    // A bulk write can give several records the same time. Give each game an
    // explicit ordinal so streaks, star lists and last-game cards survive import.
    const now = Date.now() - 1;
    for (let start = 0; start < data.history.length; start += 24) {
      const batch = data.history
        .slice(start, start + 24)
        .map((entry, i) =>
          row("record:" + entry.box.id, { ...entry, recoveredTime: now - start - i }),
        );
      const { error } = await db.items.bulkInsert(batch);
      if (error.length)
        throw Error("Couldn’t write the complete career history. Check device storage.");
    }
    await db.close();
    db = await openItems(name);
    if (!same(data, await snapshot(db, false)))
      throw Error("The restored copy did not match the backup.");
    await db.close();
    registerLibrary(name, new Date().toISOString());
    return name;
  } catch (error) {
    if (ours) {
      // Never remove a library that existed before this operation. A close
      // followed by a failed registration still needs fresh database handles.
      try {
        if (db.closed) db = await openItems(name);
        await db.remove();
      } catch {
        await db.close().catch(() => {});
        throw Error(
          "Couldn’t finish the restore or remove its temporary copy. Free up space before retrying. The original is intact.",
        );
      }
    } else await db.close();
    throw error;
  }
}
