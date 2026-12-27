import { channels } from "./channelLevels";
import { qualities, type Quality } from "@blipit/sports-core/quality";
import { createRxDatabase, type RxCollection } from "rxdb";
import { getRxStorageDexie } from "rxdb/plugins/storage-dexie";
import {
  crests,
  positions,
  validate,
  newStats,
  type Team,
  type Season,
  type Box,
  type Stats,
} from "@blipit/league";
import { validApproach, type Game, type Coach, type Penalty } from "@blipit/engine";
import { defaultAudio, type AudioSettings } from "@blipit/broadcast";
import { recoverHistory, recordTime } from "./recoverHistory";
import { same, SeasonConflict, syncSeason } from "./synchronizedSeason";
import {
  type Exhibition,
  LibraryConflict,
  exhibition,
  saveExhibition,
  createExhibition,
  removeExhibition,
  removeTeams,
  syncTeams,
} from "./synchronizedLibrary";
import { readViewing, type Viewing } from "./viewing";
export type Slot = { game: Game; label: string; seasonId: string; time: number };
export type RecordGame = { box: Box; teams: [Team, Team]; seasonId: string };
export type Library = { teams: Team[]; seasons: Season[]; slots: Slot[]; history: RecordGame[] };
export const lightingOptions = ["Matinee", "Evening", "Night"] as const;
export type Prefs = {
  view: "Classic" | "3D" | "Radio";
  viewing: Viewing;
  speed: string;
  pace: string;
  audio: AudioSettings;
  quality: Quality;
  lighting: (typeof lightingOptions)[number];
  captions: boolean;
  alerts: boolean;
  replays: boolean;
  keys: boolean;
  disabled: string[];
  aiRisk: number;
  threshold: number;
  reduced: boolean;
};
export const defaults: Prefs = {
  view: "Classic",
  viewing: readViewing(null),
  speed: "Normal",
  pace: "Realistic",
  audio: defaultAudio,
  quality: "Auto",
  lighting: "Evening",
  captions: false,
  alerts: false,
  replays: true,
  keys: true,
  disabled: [],
  aiRisk: 50,
  threshold: 50,
  reduced: false,
};

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string";
const named = (value: unknown): value is string => text(value) && !!value.trim();
const within = (value: unknown, max: number, min = 0): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const index = (value: unknown, max: number, min = 0) =>
  within(value, max, min) && Number.isInteger(value);
const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const choice = <T extends string>(value: unknown, values: readonly T[], fallback: T): T =>
  values.find((v) => v === value) ?? fallback;
const prompts = [
  "Opening strategy",
  "Power play",
  "Penalty kill",
  "Match lines",
  "Extra attacker",
  "Timeout",
  "Shootout order",
];
const key = "ice:settings:v1";

// Preferences are optional. Repair individual fields so a corrupt channel never discards a
// valid choice of view, and never enable a permission-dependent preference by truthiness.
function preferences(raw: unknown): Prefs {
  const p = object(raw) ? raw : {};
  const audio = object(p.audio) ? p.audio : {};
  const d = defaults;
  const volume = (field: "voice" | "crowd" | "effects" | "music" | "pa" | "chime") => {
    const n = audio[field];
    return within(n, 1) ? n : d.audio[field];
  };
  return {
    view: choice(p.view, ["Classic", "3D", "Radio"], d.view),
    viewing: readViewing(p.viewing),
    speed: choice(p.speed, ["Slow", "Normal", "Fast", "Instant"], d.speed),
    pace: choice(p.pace, ["Realistic", "Brisk", "Fast", "Instant"], d.pace),
    quality: choice(p.quality, qualities, d.quality),
    lighting: choice(p.lighting, lightingOptions, d.lighting),
    audio: {
      mode: choice(audio.mode, ["Off", "Radio", "TV"], d.audio.mode),
      voice: volume("voice"),
      effects: volume("effects"),
      crowd: volume("crowd"),
      music: volume("music"),
      pa: volume("pa"),
      chime: volume("chime"),
      pack: flag(audio.pack, d.audio.pack),
      fast: flag(audio.fast, d.audio.fast),
    },
    captions: flag(p.captions, d.captions),
    alerts: flag(p.alerts, d.alerts),
    keys: flag(p.keys, d.keys),
    replays: flag(p.replays, d.replays),
    reduced: flag(p.reduced, d.reduced),
    disabled: Array.isArray(p.disabled)
      ? [...new Set(p.disabled.filter((v) => prompts.includes(v)))]
      : [],
    aiRisk: within(p.aiRisk, 100) ? p.aiRisk : d.aiRisk,
    threshold: within(p.threshold, 100) ? p.threshold : d.threshold,
  };
}

/** Read the latest committed levels rather than a queued, possibly stale event.
 * A different game, broadcast mode or camera stays local to its own tab. */
export function readMixer(event?: StorageEvent) {
  if (event && (event.key !== key || !event.newValue)) return;
  try {
    if (event && event.storageArea !== localStorage) return;
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!object(raw) || !object(raw.audio)) return;
    const levels: Partial<Record<(typeof channels)[number][0], number>> = {};
    for (const [name] of channels) {
      const level = raw.audio[name];
      if (within(level, 1)) levels[name] = level;
    }
    return levels;
  } catch {
    // An invalid or inaccessible setting must never unmute a quiet tab.
    return;
  }
}

export function readPrefs(): Prefs {
  try {
    return preferences(JSON.parse(localStorage.getItem(key) ?? "null"));
  } catch {
    return preferences(null);
  }
}
export function writePrefs(prefs: Prefs): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(preferences(prefs)));
    return true;
  } catch {
    return false;
  }
}

type Row = { id: string; v: number; value: string };
const hex = (value: string) => text(value) && /^#[A-Fa-f\d]{6}$/.test(value);
const pair = (values: number[]) =>
  Array.isArray(values) && values.length === 2 && values.every(Number.isFinite);
const point = (p: { x: number; y: number }) => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
const actor = (p: { x: number; y: number; vx: number; vy: number }) =>
  point(p) && Number.isFinite(p.vx) && Number.isFinite(p.vy);
const person = (i: number) => index(i, 39);
const validTeam = (t: Team) => {
  if (
    !object(t) ||
    !named(t.id) ||
    !named(t.name) ||
    !text(t.abbr) ||
    !text(t.city) ||
    !text(t.revision) ||
    (t.playerSerial !== undefined &&
      (!Number.isSafeInteger(t.playerSerial) || t.playerSerial < 0)) ||
    !crests.includes(t.crest) ||
    !["Double", "Single", "Plain"].includes(t.stripes) ||
    (t.front !== undefined && !["Crest", "City", "Name", "Number"].includes(t.front)) ||
    (t.sleeves !== undefined && !["Bands", "Shoulders", "Plain"].includes(t.sleeves)) ||
    ![t.primary, t.secondary, t.home, t.away].every(hex) ||
    !Array.isArray(t.players) ||
    !object(t.units) ||
    ![t.units.pp, t.units.pk, t.units.ot, t.units.so].every(Array.isArray) ||
    Object.keys(t.units).length !== 4
  )
    return false;
  if (
    !t.players.every(
      (p) =>
        object(p) &&
        named(p.id) &&
        named(p.name) &&
        positions.includes(p.position) &&
        (p.hand === "L" || p.hand === "R") &&
        [p.skin, p.hair, p.tape].every(hex) &&
        typeof p.visor === "boolean" &&
        typeof p.locked === "boolean" &&
        index(p.face, 29) &&
        (p.muscle === undefined || (index(p.muscle, 5) && p.muscle >= 1)) &&
        [p.helmet, p.gloves, p.stick, p.pads, p.skateLaces].every(
          (v) => v === undefined || hex(v),
        ) &&
        within(p.height, 82, 65) &&
        within(p.build, 5, 1) &&
        within(p.aggression, 100) &&
        within(p.creativity, 100),
    )
  )
    return false;
  return validate(t).length === 0;
};
const teamsOK = (teams: Team[], size?: number) =>
  Array.isArray(teams) &&
  (size === undefined || teams.length === size) &&
  teams.every(validTeam) &&
  new Set(teams.map((t) => t.id)).size === teams.length;
const statKeys = Object.keys(newStats()) as (keyof Stats)[];
function scores(b: Box | Game) {
  return (
    named(b.id) &&
    text(b.seed) &&
    index(b.period, Number.MAX_SAFE_INTEGER, 1) &&
    [b.shots, b.shootout, b.score].every(pair) &&
    [-1, 0, 1].includes(b.forfeit) &&
    Array.isArray(b.periods) &&
    b.periods.length >= 1 &&
    b.periods.every(pair) &&
    Array.isArray(b.stats) &&
    b.stats.length === 40 &&
    b.stats.every((row) => row && statKeys.every((k) => Number.isFinite(row[k]))) &&
    Array.isArray(b.goals) &&
    b.goals.every(
      (g) =>
        g &&
        person(g.player) &&
        text(g.type) &&
        Number.isFinite(g.clock) &&
        Number.isInteger(g.period) &&
        Array.isArray(g.helpers) &&
        g.helpers.every(person),
    )
  );
}
function boxOK(b: Box, away: string, home: string) {
  return (
    !!b &&
    Array.isArray(b.teams) &&
    b.teams.length === 2 &&
    b.teams[0] === away &&
    b.teams[1] === home &&
    scores(b)
  );
}
function seasonOK(s: Season) {
  if (
    !object(s) ||
    s.version !== 1 ||
    !named(s.id) ||
    !named(s.franchise) ||
    !named(s.name) ||
    !named(s.seed) ||
    !Number.isInteger(s.day) ||
    !Number.isInteger(s.year) ||
    !teamsOK(s.teams, s.days === 60 ? 16 : 8) ||
    ![14, 28, 42, 60].includes(s.days) ||
    !(s.days === 60 ? s.qualifiers === 8 : [2, 4].includes(s.qualifiers)) ||
    !Array.isArray(s.conferences) ||
    !s.conferences.every(text) ||
    !Array.isArray(s.divisions) ||
    !s.divisions.every(text)
  )
    return false;
  const club = (i: number) => index(i, s.teams.length - 1);
  return (
    (s.managed === -1 || club(s.managed)) &&
    (s.champion === undefined || s.teams.some((t) => t.id === s.champion)) &&
    Array.isArray(s.series) &&
    s.series.every(
      (r) =>
        r &&
        named(r.id) &&
        text(r.title) &&
        club(r.high) &&
        club(r.low) &&
        r.high !== r.low &&
        pair(r.wins) &&
        [3, 5, 7].includes(r.best) &&
        Number.isInteger(r.round) &&
        (r.winner === undefined || club(r.winner)),
    ) &&
    Array.isArray(s.games) &&
    s.games.length >= (s.days * s.teams.length) / 2 &&
    s.games.every(
      (f) =>
        f &&
        named(f.id) &&
        text(f.seed) &&
        Number.isInteger(f.day) &&
        club(f.away) &&
        club(f.home) &&
        f.away !== f.home &&
        (f.series === undefined || s.series.some((r) => r.id === f.series)) &&
        (f.box === undefined ||
          (f.id === f.box.id && boxOK(f.box, s.teams[f.away].id, s.teams[f.home].id))),
    )
  );
}

const validCoach = (c: Coach) =>
  !!c &&
  ["Attack", "Protect", "Balanced"].includes(c.strategy) &&
  [1, 2, 3].includes(c.forecheck) &&
  ["Chip", "Stretch", "Carry"].includes(c.breakout) &&
  ["Crash", "Umbrella"].includes(c.special) &&
  [c.pull, c.match, c.timeout].every((x) => typeof x === "boolean") &&
  index(c.line, 3, -1) &&
  index(c.pair, 2, -1) &&
  [18, 19].includes(c.goalie) &&
  within(c.risk, 100) &&
  within(c.pressure, 100) &&
  Array.isArray(c.order) &&
  c.order.length >= 3 &&
  new Set(c.order).size === c.order.length &&
  c.order.every((i) => index(i, 17));
const discipline = (p: Pick<Penalty, "i" | "kind" | "offset" | "reason">) =>
  !!p &&
  person(p.i) &&
  ["Minor", "Double", "Major", "Misconduct"].includes(p.kind) &&
  typeof p.offset === "boolean" &&
  text(p.reason);
const penalty = (p: Penalty) =>
  discipline(p) &&
  p.side === Number(p.i >= 20) &&
  Number.isFinite(p.remaining) &&
  typeof p.queued === "boolean";
const possiblePlayer = (n: number) => index(n, 39, -1);
const side = (n: number) => index(n, 1, -1);
const positive = (n: number) => Number.isFinite(n) && n > 0;

// These records are simulation snapshots. Reject the whole record if resuming it would
// require making up a player, a clock, an event, an assignment or an input.
function playable(g: Game) {
  if (
    !object(g) ||
    (g.version !== 1 && g.version !== 2) ||
    g.seedVersion !== 1 ||
    g.rules?.version !== 1 ||
    typeof g.rules.playoff !== "boolean" ||
    (g.rules.reliefTiebreak !== undefined && typeof g.rules.reliefTiebreak !== "boolean") ||
    !positive(g.rules.periodSeconds) ||
    !positive(g.rules.otSeconds) ||
    !teamsOK(g.teams, 2) ||
    !scores(g) ||
    !Number.isSafeInteger(g.tick) ||
    g.tick < 0 ||
    !["faceoff", "play", "intermission", "shootout", "final"].includes(g.phase) ||
    ![g.prompt, g.flight, g.stoppage].every(text) ||
    !side(g.managed) ||
    (g.prompt !== "" && (!prompts.includes(g.prompt) || g.managed < 0)) ||
    ![
      g.key,
      g.clock,
      g.wait,
      g.held,
      g.loose,
      g.shotQuality,
      g.asked,
      g.lastPass,
      g.releaseAt,
      g.autoRisk,
    ].every(Number.isFinite) ||
    ![g.shotBy, g.intended, g.last, g.penaltyFrom].every(possiblePlayer) ||
    ![g.icing, g.offside].every(side) ||
    !point(g.spot) ||
    !actor(g.puck) ||
    !possiblePlayer(g.puck.owner) ||
    ![g.puck.z, g.puck.vz].every(Number.isFinite) ||
    (g.releasePoint !== undefined && !point(g.releasePoint)) ||
    (g.saveContact !== undefined &&
      (!point(g.saveContact) ||
        !within(g.saveContact.z, 4.5) ||
        !index(g.saveContact.tick, g.tick) ||
        !person(g.saveContact.goalie) ||
        g.saveContact.goalie % 20 < 18 ||
        !["freeze", "outlet", "rebound"].includes(g.saveContact.response))) ||
    ![g.chances, g.changed, g.line, g.pair, g.strength, g.attempts, g.hold].every(pair) ||
    !g.line.every((i) => index(i, 3)) ||
    !g.pair.every((i) => index(i, 2))
  )
    return false;
  if (
    !Array.isArray(g.players) ||
    g.players.length !== 40 ||
    !g.players.every(
      (p, i) =>
        actor(p) &&
        p.i === i &&
        p.side === Number(i >= 20) &&
        p.slot === i % 20 &&
        point(p.target) &&
        point(p.lastSeen) &&
        [p.intent, p.action, p.trace, p.memory].every(text) &&
        [p.energy, p.confidence, p.reaction, p.next, p.shift, p.since].every(Number.isFinite) &&
        (p.replacement === undefined ||
          (person(p.replacement) && Math.floor(p.replacement / 20) === p.side)) &&
        (p.sight === undefined ||
          (p.sight &&
            side(p.sight.side) &&
            Number.isFinite(p.sight.vx) &&
            Number.isFinite(p.sight.vy))),
    ) ||
    !Array.isArray(g.active) ||
    g.active.length !== 2 ||
    !g.active.every(
      (line, s) =>
        Array.isArray(line) &&
        new Set(line).size === line.length &&
        line.every((i) => person(i) && Math.floor(i / 20) === s),
    ) ||
    !Array.isArray(g.coaches) ||
    g.coaches.length !== 2 ||
    !g.coaches.every(validCoach)
  )
    return false;
  if (
    !Array.isArray(g.penalties) ||
    !g.penalties.every(penalty) ||
    (g.delayed !== null && !penalty(g.delayed)) ||
    !Array.isArray(g.ejected) ||
    !g.ejected.every(person) ||
    !Array.isArray(g.touches) ||
    !g.touches.every(person) ||
    (g.pendingDiscipline !== undefined &&
      (!Array.isArray(g.pendingDiscipline) || !g.pendingDiscipline.every(discipline))) ||
    (g.fight !== undefined &&
      (!g.fight || !person(g.fight.a) || !person(g.fight.b) || !Number.isFinite(g.fight.until)))
  )
    return false;
  return (
    Array.isArray(g.events) &&
    g.events.length > 0 &&
    g.events.every(
      (e) =>
        point(e) &&
        text(e.text) &&
        named(e.kind) &&
        Number.isInteger(e.tick) &&
        Number.isInteger(e.period) &&
        Number.isFinite(e.clock) &&
        side(e.side) &&
        possiblePlayer(e.player) &&
        possiblePlayer(e.other) &&
        pair(e.score),
    ) &&
    validApproach(g) &&
    Array.isArray(g.commands) &&
    g.commands.every(
      (c) =>
        c &&
        Number.isInteger(c.tick) &&
        c.tick >= 0 &&
        c.tick <= g.tick &&
        index(c.side, 1) &&
        (c.managed === undefined || side(c.managed)) &&
        (c.source === "human" || c.source === "auto") &&
        object(c.patch) &&
        Object.keys(c.patch).every((k) => Object.hasOwn(g.coaches[c.side], k)) &&
        validCoach({ ...g.coaches[c.side], ...c.patch }),
    )
  );
}

type Entry =
  | { kind: "teams"; data: Team[] }
  | { kind: "slot"; data: Slot }
  | { kind: "season"; data: Season }
  | { kind: "record"; data: RecordGame };
function inspect(id: string, value: unknown): Entry {
  if (id === "teams" && Array.isArray(value) && teamsOK(value))
    return { kind: "teams", data: value };
  if (/^slot:.+/.test(id)) {
    const data = value as Slot;
    if (
      data &&
      text(data.label) &&
      text(data.seasonId) &&
      Number.isFinite(data.time) &&
      playable(data.game) &&
      id === "slot:" + data.game.id
    )
      return { kind: "slot", data };
  }
  if (/^season:.+/.test(id)) {
    const data = value as Season;
    if (seasonOK(data) && id === "season:" + data.id) return { kind: "season", data };
  }
  if (/^record:.+/.test(id)) {
    const data = value as RecordGame;
    if (
      data &&
      text(data.seasonId) &&
      teamsOK(data.teams, 2) &&
      boxOK(data.box, data.teams[0].id, data.teams[1].id) &&
      id === "record:" + data.box.id
    )
      return { kind: "record", data };
  }
  throw Error("Incompatible save. Its original data is still stored.");
}
export function readRow(row: Row) {
  if (row.v !== 1) throw Error("Unsupported data version. Open with a compatible copy of Ice.");
  return inspect(row.id, JSON.parse(row.value));
}
export function decode(row: Row) {
  return readRow(row).data;
}

// Reading a backup must not run startup repairs or generate replacement teams.
export async function openItems(name: string) {
  const db = await createRxDatabase<{ items: RxCollection<Row> }>({
    name,
    storage: getRxStorageDexie(),
    multiInstance: true,
  });
  try {
    await db.addCollections({
      items: {
        schema: {
          version: 0,
          primaryKey: "id",
          type: "object",
          properties: {
            id: { type: "string", maxLength: 200 },
            v: { type: "integer" },
            value: { type: "string" },
          },
          required: ["id", "v", "value"],
        },
      },
    });
    return db;
  } catch (cause) {
    await db.close();
    throw cause;
  }
}

export async function openStore(name = "blipiticev1") {
  const db = await openItems(name);
  const data: Library = { teams: [], seasons: [], slots: [], history: [] };
  let error = "",
    first = true;
  // Keep unreadable rows in place. Do not let a later autosave or initial team
  // generation replace data the current build could not understand.
  const protectedIds = new Set<string>();
  // null remembers a local deletion until this tab closes. A late page-hide
  // callback must not turn a save into a fresh insert.
  const savedSlots = new Map<string, (Exhibition & { seasonId: string }) | null>();
  let clubs: Team[] | undefined;
  const seasonRows: { entry: Season; time: number }[] = [];
  const records: { entry: RecordGame; time: number }[] = [];
  try {
    for (const row of await db.items.find().exec()) {
      try {
        const item = readRow(row);
        switch (item.kind) {
          case "teams":
            data.teams = item.data;
            clubs = structuredClone(item.data);
            first = false;
            break;
          case "slot":
            data.slots.push(item.data);
            savedSlots.set(row.id, { ...exhibition(row, item.data), seasonId: item.data.seasonId });
            break;
          case "season":
            seasonRows.push({ entry: item.data, time: row.toJSON(true)._meta.lwt });
            break;
          case "record":
            // Completed games are written once, in sequence. RxDB timestamps
            // that write even for older saves and distinguishes same-ms writes.
            // A primary-key scan alone gives arbitrary streaks after reload.
            records.push({
              entry: item.data,
              time: recordTime(item.data, row.toJSON(true)._meta.lwt),
            });
            break;
        }
      } catch {
        protectedIds.add(row.id);
        error =
          "Some local records use an incompatible format. They remain stored. Open the original version to recover them.";
        first = false;
      }
    }
  } catch (cause) {
    await db.close();
    throw cause;
  }
  data.slots.sort((a, b) => b.time - a.time || b.game.id.localeCompare(a.game.id));
  const seen = new Set([...protectedIds, ...records.map((r) => "record:" + r.entry.box.id)]);
  try {
    records.push(...(await recoverHistory(db.items, seasonRows, seen, data.slots)));
  } catch {
    // Storage pressure must not stop a player from accessing the intact saves.
    error ||= "Some career records could not be restored. Free space and reload to try again.";
  }
  data.history = records.sort((a, b) => b.time - a.time).map((r) => r.entry);
  data.seasons = seasonRows.sort((a, b) => b.time - a.time).map((r) => r.entry);
  // Keep a separate baseline from the optimistic library in the current tab.
  // Retain it after removal so a late worker result cannot reinsert a season.
  const prior = new Map(data.seasons.map((s) => [s.id, s]));
  // Autosaves from a second tab can arrive after the final or abandonment.
  // Ignore those stale slots on load without deleting potentially recoverable data.
  data.slots = data.slots.filter(
    (slot) =>
      !slot.seasonId ||
      prior.get(slot.seasonId)?.games.some((f) => f.id === slot.game.id && !f.box),
  );
  const accepted = new Map(prior);
  let pending: Promise<Season | undefined> = Promise.resolve(undefined);
  async function put(id: string, value?: unknown, replacing?: string) {
    if (protectedIds.has(id))
      throw Error("Cannot overwrite a record from an incompatible version.");
    if (!/^((slot|season|record):.+|teams)$/.test(id) || id.length > 200)
      throw Error("Invalid storage key.");
    // Serialize before joining the write queue. Simulation ticks may mutate the
    // caller's object while IndexedDB finishes a preceding request.
    const row = value === undefined ? undefined : { id, v: 1, value: JSON.stringify(value) };
    const entry = row && readRow(row);
    const before = clubs;
    pending = pending
      .catch(() => {})
      .then(async () => {
        if (!row) {
          if (id.startsWith("slot:")) {
            const previous = savedSlots.get(id);
            if (previous === null) return;
            if (previous) await removeExhibition(previous);
            // A failed first save may exist only in this tab. Never remove a
            // document which appeared elsewhere since the library was opened.
            else if (await db.items.findOne(id).exec())
              throw new LibraryConflict(
                "Another tab changed or deleted this game. The save wasn’t removed.",
              );
            savedSlots.set(id, null);
            return;
          }
          if (id === "teams") {
            await removeTeams(db.items, before, (r) => decode(r) as Team[]);
            clubs = undefined;
            return;
          }
          await db.items.findOne(id).remove();
          if (id.startsWith("season:")) accepted.delete(id.slice(7));
          return;
        }
        if (entry?.kind === "teams") {
          clubs = await syncTeams(db.items, before, entry.data, (r) => decode(r) as Team[]);
          return;
        }
        if (entry?.kind === "slot") {
          const previous = savedSlots.get(id);
          const { seasonId } = entry.data;
          if (previous && previous.seasonId !== seasonId)
            throw new LibraryConflict("This save belongs to a different competition.");
          const target = replacing === undefined ? undefined : savedSlots.get("slot:" + replacing);
          if (
            replacing !== undefined &&
            (!target || target.seasonId || previous !== undefined || seasonId)
          )
            throw new LibraryConflict("The selected save is no longer available.");
          const next =
            previous === undefined && !seasonId
              ? await createExhibition(
                  db.items,
                  row,
                  entry.data,
                  (r) => decode(r) as Slot,
                  target ?? undefined,
                )
              : await saveExhibition(db.items, previous, row, entry.data);
          if (target) savedSlots.set("slot:" + replacing, null);
          savedSlots.set(id, { ...next, seasonId });
          return;
        }
        if (entry?.kind === "season") {
          const proposed = entry.data;
          const saved = await syncSeason(
            db.items,
            prior.get(proposed.id),
            proposed,
            (r) => decode(r) as Season,
          );
          accepted.set(saved.id, saved);
          prior.set(saved.id, saved);
          return saved;
        }
        if (entry?.kind === "record") {
          const { box, seasonId } = entry.data;
          if (seasonId && prior.has(seasonId)) {
            const result = accepted.get(seasonId)?.games.find((g) => g.id === box.id)?.box;
            if (!same(result, box))
              throw new SeasonConflict("This result doesn't match the saved schedule.");
          }
          // A second tab recording the same final must not rewrite its
          // completion timestamp, or substitute a different score sheet.
          try {
            await db.items.insert(row);
          } catch (cause) {
            const winner = await db.items.findOne(id).exec();
            if (!winner) throw cause;
            const found = readRow(winner);
            if (
              found.kind !== "record" ||
              found.data.seasonId !== seasonId ||
              !same(found.data.box, box)
            )
              throw new SeasonConflict("A different result is already in career history.");
          }
          return;
        }
        throw Error("Unrecognized record type.");
      });
    return pending;
  }
  const savedTeams = () => structuredClone(clubs ?? []);
  return { db, put, data, savedTeams, first, error, flush: () => pending };
}
export function remember(history: RecordGame[], entry: RecordGame) {
  return history.some((r) => r.box.id === entry.box.id) ? history : [entry, ...history];
}
