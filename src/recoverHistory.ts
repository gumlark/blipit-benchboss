import { box } from "@blipit/engine";
import type { Box, Season, Team } from "@blipit/league";
import type { RxCollection } from "rxdb";
import type { RecordGame, Slot } from "./store";
import { same } from "./synchronizedSeason";

type Row = { id: string; v: number; value: string };
type Stamped<T> = { entry: T; time: number };
const key = (b: Box) => "record:" + b.id;

// A repair write may be months newer than the game it restores. Preserve
// the ordering estimate on subsequent reloads without changing legacy rows.
export function recordTime(entry: RecordGame, writtenAt: number) {
  const time = (entry as RecordGame & { recoveredTime?: unknown }).recoveredTime;
  return typeof time === "number" && Number.isFinite(time) && time >= 0 && time <= writtenAt
    ? time
    : writtenAt;
}

function lineup(team: Team, box: Box, offset: number): Team {
  const first = box.stats[offset + 18].toi > 0;
  const second = box.stats[offset + 19].toi > 0;
  // Only a lone appearance is unambiguous. A split game has no substitution
  // log in its box. Retain the club's frozen selection and both real TOI rows.
  return { ...team, starter: first === second ? team.starter : first ? 18 : 19 };
}

function existing(row: Row, time: number, proposed: RecordGame): Stamped<RecordGame> | undefined {
  if (row.v !== 1) return;
  try {
    const entry = JSON.parse(row.value) as RecordGame;
    if (
      entry.seasonId === proposed.seasonId &&
      same(entry.box, proposed.box) &&
      entry.teams.length === 2 &&
      entry.teams.every(
        (t, i) =>
          [18, 19].includes(t.starter) &&
          same({ ...t, starter: proposed.teams[i].starter }, proposed.teams[i]),
      )
    )
      return { entry, time: recordTime(entry, time) };
  } catch {
    // Unreadable rows, including those from another app version, are never replaced.
  }
}

async function gaps(
  items: RxCollection<Row>,
  { entry: s, time }: Stamped<Season>,
  seen: Set<string>,
  earlierYearMissing: boolean,
) {
  const completed = s.games
    .flatMap((f) => (f.box ? [{ box: f.box, away: f.away, home: f.home, day: f.day }] : []))
    .sort((a, b) => a.day - b.day);
  const first = completed.find((f) => !seen.has(key(f.box)));
  // A missing older day must predate any surviving result on a later day.
  // No additional reads for the ordinary single interrupted final.
  const anchors = completed
    .filter((f) => (earlierYearMissing || (first && f.day > first.day)) && seen.has(key(f.box)))
    .map((f) => key(f.box));
  const known = anchors.length ? await items.findByIds(anchors).exec() : undefined;
  const found: Stamped<RecordGame>[] = [];
  let cursor = time;
  // The season commit is the most recent known instant. For several missing
  // results, use schedule order within a day and step back a microsecond each.
  for (let end = completed.length; end > 0;) {
    let start = end - 1;
    while (start > 0 && completed[start - 1].day === completed[end - 1].day) start--;
    for (let i = end - 1; i >= start; i--) {
      const { box, away, home } = completed[i];
      if (seen.has(key(box))) continue;
      found.push({
        time: cursor,
        entry: {
          box,
          seasonId: s.id,
          teams: [lineup(s.teams[away], box, 0), lineup(s.teams[home], box, 20)],
        },
      });
      cursor -= 0.001;
    }
    for (let i = start; known && i < end; i++) {
      const f = completed[i],
        row = known.get(key(f.box));
      if (!row || row.v !== 1) continue;
      try {
        const value = JSON.parse(row.value) as RecordGame;
        if (value.seasonId === s.id && same(value.box, f.box))
          cursor = Math.min(cursor, recordTime(value, row.toJSON(true)._meta.lwt) - 0.001);
      } catch {
        // A protected row gives no trustworthy ordering information.
      }
    }
    end = start;
  }
  return { found, cursor };
}

/** Recover completed boxes from validated schedules and exhibition saves. A concurrent
 * writer wins by primary key. Never replace an existing or protected row. */
export async function recoverHistory(
  items: RxCollection<Row>,
  seasons: Stamped<Season>[],
  seen: Set<string>,
  slots: readonly Slot[] = [],
): Promise<Stamped<RecordGame>[]> {
  const missing: Stamped<RecordGame>[] = [];
  // An exhibition saves its final before the career record. Use exactly the
  // teams that played, even if the saved clubs have changed since that night.
  for (const { game, seasonId, time } of slots) {
    if (seasonId || game.phase !== "final" || seen.has("record:" + game.id)) continue;
    if (seasons.some(({ entry }) => entry.games.some((f) => f.id === game.id))) continue;
    missing.push({ entry: { box: box(game), teams: game.teams, seasonId }, time });
  }
  // A later rename can make an older season the most recently written row.
  // Bound an interrupted year by its own franchise's next season, including
  // surviving dates there. A clean startup only scans fixture IDs.
  const oldest = new Map<string, number>();
  for (const { entry: s } of seasons)
    if (s.games.some((f) => f.box && !seen.has(key(f.box))))
      oldest.set(s.franchise, Math.min(s.year, oldest.get(s.franchise) ?? Infinity));
  if (!oldest.size && !missing.length) return [];
  const limits = new Map<string, number>();
  for (const { entry, time } of seasons.slice().sort((a, b) => b.entry.year - a.entry.year)) {
    const year = oldest.get(entry.franchise);
    if (year === undefined || entry.year < year) continue;
    const last = Math.min(time, limits.get(entry.franchise) ?? Infinity);
    const { found, cursor } = await gaps(items, { entry, time: last }, seen, entry.year > year);
    missing.push(...found);
    limits.set(entry.franchise, cursor);
  }
  missing.sort((a, b) => a.time - b.time);
  const candidates = new Map<string, Stamped<RecordGame>>();
  for (const item of missing) candidates.set(key(item.entry.box), item);
  const rows = [...candidates];
  const recovered: Stamped<RecordGame>[] = [];
  for (let i = 0; i < rows.length; i += 24) {
    const batch = rows.slice(i, i + 24);
    const { error } = await items.bulkInsert(
      batch.map(([id, { entry, time }]) => ({
        id,
        v: 1,
        value: JSON.stringify({ ...entry, recoveredTime: time }),
      })),
    );
    const failures = new Map(error.map((e) => [e.documentId, e]));
    for (const [id, item] of batch) {
      const failure = failures.get(id);
      if (failure && failure.status !== 409) throw failure;
      seen.add(id);
      if (!failure) {
        const entry = { ...item.entry, recoveredTime: item.time };
        recovered.push(structuredClone({ entry, time: item.time }));
        continue;
      }
      const winner = failure.documentInDb;
      if (!winner || winner._deleted) continue;
      const record = existing(winner, winner._meta.lwt, item.entry);
      if (record) recovered.push(record);
    }
  }
  return recovered.sort((a, b) => a.time - b.time);
}
