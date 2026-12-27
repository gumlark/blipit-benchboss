import "fake-indexeddb/auto";
import { qualities } from "@blipit/sports-core/quality";
import { afterEach, vi } from "vitest";
import { defaults, readPrefs, writePrefs, type Slot } from "./store";
import { createSeason, finalize } from "@blipit/league";
import { step, coach, setManager, type Game } from "@blipit/engine";

import { it, expect } from "vitest";
import { openStore, remember, decode } from "./store";
import { makeLeague } from "@blipit/league";
import { simulate, start, box } from "@blipit/engine";
it("starts in 3D with captions and keeps explicit viewing preferences", () => {
  let raw: string | null = null;
  vi.stubGlobal("localStorage", {
    getItem: () => raw,
    setItem: (_: string, value: string) => {
      raw = value;
    },
  });
  expect(readPrefs()).toMatchObject({ view: "3D", captions: true });
  raw = JSON.stringify({ speed: "Slow" });
  expect(readPrefs()).toMatchObject({ speed: "Slow", view: "3D", captions: true });
  for (const view of ["Classic", "3D", "Radio"] as const) {
    expect(writePrefs({ ...defaults, view, captions: false })).toBe(true);
    expect(readPrefs()).toMatchObject({ view, captions: false });
  }
});

it.each(["Matinee", "Evening", "Night"] as const)(
  "retains %s arena lighting through reload",
  (lighting) => {
    let raw = "";
    vi.stubGlobal("localStorage", {
      getItem: () => raw,
      setItem: (_: string, value: string) => {
        raw = value;
      },
    });
    expect(writePrefs({ ...defaults, lighting })).toBe(true);
    expect(readPrefs().lighting).toBe(lighting);
  },
);
it.each(qualities)("persists the %s graphics tier without changing the view", (quality) => {
  let raw = "";
  vi.stubGlobal("localStorage", {
    getItem: () => raw,
    setItem: (_: string, value: string) => {
      raw = value;
    },
  });
  expect(writePrefs({ ...defaults, view: "3D", quality })).toBe(true);
  expect(readPrefs()).toEqual({ ...defaults, view: "3D", quality });
});
it("survives IndexedDB close and checks versions before reading data", async () => {
  const [a, b] = makeLeague("vault");
  const game = start(a, b, "night", { id: "night", periodSeconds: 30, otSeconds: 10 });
  const db = await openStore("icevaulttest");
  await db.put("slot:night", { game, label: "night", time: 1, seasonId: "" });
  await db.db.close();
  const next = await openStore("icevaulttest");
  expect(next.data.slots[0].game).toEqual(game);
  expect(() => decode({ id: "slot:future", v: 3, value: "{}" })).toThrow();
  expect(() => decode({ id: "slot:old", v: 1, value: '{"game":{"version":0}}' })).toThrow();
  await next.db.remove();
  const entry = { box: box(simulate(game)), teams: game.teams, seasonId: "" };
  const first = remember([], entry);
  expect(remember(first, entry)).toBe(first);
});

afterEach(() => vi.unstubAllGlobals());

it("salvages valid options without trusting arbitrary preferences", () => {
  const raw = JSON.stringify({
    speed: "hyper",
    pace: "Brisk",
    view: "Radio",
    quality: "Unknown quality",
    lighting: "Outside",
    alerts: "yes",
    keys: 0,
    captions: true,
    aiRisk: 900,
    threshold: 0,
    disabled: ["Match lines", null, "unknown", "Match lines"],
    audio: { mode: "TV", voice: 0, pa: 2, crowd: 0.35, music: "loud", pack: false },
    extra: true,
  });
  const write = vi.fn();
  vi.stubGlobal("localStorage", { getItem: () => raw, setItem: write });
  const p = readPrefs();
  expect(p).toEqual({
    ...defaults,
    pace: "Brisk",
    view: "Radio",
    captions: true,
    threshold: 0,
    disabled: ["Match lines"],
    audio: { ...defaults.audio, voice: 0, crowd: 0.35, pack: false },
  });
  expect(write).not.toHaveBeenCalled();
  expect(writePrefs({ ...p, speed: "broken" })).toBe(true);
  expect(write).toHaveBeenCalledWith("ice:settings:v1", expect.any(String));
  expect(JSON.parse(write.mock.calls[0][1])).toEqual(p);
});
it.each([
  "",
  "[]",
  "null",
  "{",
  '{"audio":null,"disabled":null}',
  '{"audio":[],"disabled":"Power play"}',
])("recovers from malformed preference payload %s", (raw) => {
  vi.stubGlobal("localStorage", { getItem: () => raw });
  const p = readPrefs();
  expect(p).toEqual(defaults);
  p.audio.voice = 0;
  p.disabled.push("Timeout");
  expect(readPrefs().audio.voice).toBeGreaterThan(0);
  expect(readPrefs().disabled).toHaveLength(0);
});
it("exposes denied writes to the caller while blocked reads use defaults", () => {
  const blocked = () => {
    throw Error("Denied");
  };
  vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
  expect(readPrefs()).toEqual(defaults);
  expect(writePrefs(defaults)).toBe(false);
});

function slot(): Slot {
  const [away, home] = makeLeague("storage");
  return {
    game: start(away, home, "ice", { id: "demo", periodSeconds: 25, otSeconds: 8 }),
    label: "Weekend",
    seasonId: "",
    time: 4,
  };
}
const row = (id: string, data: unknown) => ({ id, v: 1, value: JSON.stringify(data) });

it("accepts old roster snapshots and checks the persisted replacement counter", () => {
  const [team] = makeLeague();
  expect(decode(row("teams", [team]))).toEqual([team]);
  for (const playerSerial of [0, 10, Number.MAX_SAFE_INTEGER]) {
    const updated = { ...team, playerSerial };
    expect(decode(row("teams", [updated]))).toEqual([updated]);
  }
  for (const playerSerial of [-1, "1", null, 2.5, Number.MAX_SAFE_INTEGER + 1])
    expect(() => decode(row("teams", [{ ...team, playerSerial }]))).toThrow();
});

it("keeps earlier snapshots without a save contact and validates a later impact", () => {
  const current = slot();
  const load = (contact?: unknown) =>
    decode(
      row("slot:demo", {
        ...current,
        game: { ...current.game, saveContact: contact },
      }),
    );
  expect(load()).toEqual(current);
  const game = current.game;
  while (game.tick < 1500 && game.phase !== "final" && !game.saveContact) step(game);
  expect(game.saveContact).toBeDefined();
  const contact = game.saveContact!;
  expect(load(contact)).toEqual(current);
  for (const goalie of [18, 19, 38, 39])
    for (const response of ["freeze", "outlet", "rebound"])
      expect(() => load({ ...contact, goalie, response })).not.toThrow();
  for (const patch of [
    { x: null },
    { y: "2" },
    { z: -0.01 },
    { z: 5 },
    { tick: -1 },
    { tick: 1.5 },
    { tick: game.tick + 1 },
    { goalie: 17 },
    { goalie: 37 },
    { goalie: 58 },
    { goalie: 18.5 },
    { response: "shot" },
    { response: undefined },
  ])
    expect(() => load({ ...contact, ...patch })).toThrow();
  for (const malformed of [null, false, "save", []]) expect(() => load(malformed)).toThrow();
});

it("keeps valid records available and unreadable records untouched, including after failed writes", async () => {
  const good = slot();
  const first = await openStore("iceprotected");
  await first.put("teams", good.game.teams);
  await first.put("slot:demo", good);
  const bad = { id: "slot:newer", v: 2, value: '{"future":"preserve me"}' };
  await first.db.items.insert(bad);
  await first.db.items.insert({ id: "record:old", v: 1, value: "{bad" });
  await first.db.close();
  const recovered = await openStore("iceprotected");
  try {
    expect(recovered.first).toBe(false);
    expect(recovered.error).toMatch(/incompatible/i);
    expect(recovered.data.slots).toEqual([good]);
    expect(recovered.data.teams).toEqual(good.game.teams);
    expect(recovered.data.history).toHaveLength(0);
    await expect(recovered.put("slot:newer", good)).rejects.toThrow(/incompatible/);
    await expect(recovered.put("slot:newer")).rejects.toThrow(/incompatible/);
    expect(await recovered.db.items.findOne(bad.id).exec()).toMatchObject(bad);
    await expect(recovered.put("slot:demo", { game: null })).rejects.toThrow();
    await expect(recovered.put("other:record", {})).rejects.toThrow();
    await recovered.put("slot:demo", { ...good, label: "Revised" });
    const updated = await recovered.db.items.findOne("slot:demo").exec();
    expect(decode(updated!)).toEqual({ ...good, label: "Revised" });
    await recovered.put("slot:demo");
    await recovered.flush();
    expect(await recovered.db.items.findOne("slot:demo").exec()).toBeNull();
  } finally {
    await recovered.db.remove();
  }
});

const damaged: [string, (g: Game) => void][] = [
  ["future rules", (g) => Object.assign(g.rules, { version: 2 })],
  ["unknown relief behavior", (g) => Object.assign(g.rules, { reliefTiebreak: "true" })],
  ["unknown phase", (g) => Object.assign(g, { phase: "office" })],
  [
    "invalid prompt",
    (g) => {
      g.prompt = "__proto__";
      g.managed = 1;
    },
  ],
  ["missing clock", (g) => Object.assign(g, { clock: null })],
  [
    "broken possession",
    (g) => {
      g.puck.owner = 40;
    },
  ],
  [
    "non-numeric puck",
    (g) => {
      g.puck.x = Infinity;
    },
  ],
  [
    "illegal assignments",
    (g) => {
      g.teams[0].units.pp[1] = 18;
    },
  ],
  ["missing unit", (g) => Object.assign(g.teams[1].units, { ot: undefined })],
  [
    "missing identity",
    (g) => {
      g.players.pop();
    },
  ],
  ["missing stat", (g) => Object.assign(g.stats[1], { toi: undefined })],
  ["unknown penalty", (g) => Object.assign(g, { penalties: [{ i: 41 }] })],
  [
    "invalid goalie",
    (g) => {
      g.coaches[1].goalie = 3;
    },
  ],
  [
    "wrong bench",
    (g) => {
      g.active[0] = [20];
    },
  ],
  [
    "bad log reference",
    (g) => {
      g.events[0].player = 52;
    },
  ],
  [
    "invalid command",
    (g) => {
      g.commands.push({ side: 0, tick: 0, source: "human", patch: { order: [1, 1, 2] } });
    },
  ],
];
it.each(damaged)(
  "refuses a partial simulation with %s before exposing it to the engine",
  (_, damage) => {
    const entry = slot();
    damage(entry.game);
    expect(() => decode(row("slot:demo", entry))).toThrow();
  },
);

it("saves a snapshot before the next mutable tick, even for queued writes", async () => {
  const db = await openStore("icequeue");
  const entry = slot();
  try {
    const first = db.put("slot:demo", entry);
    step(entry.game);
    const second = db.put("slot:demo", entry);
    step(entry.game);
    await Promise.all([first, second]);
    const saved = await db.db.items.findOne("slot:demo").exec();
    expect(decode(saved!)).toMatchObject({ game: { tick: 1 } });
  } finally {
    await db.db.remove();
  }
});

it("restores game completion order across mixed league and exhibition writes", async () => {
  const db = await openStore("icechronology");
  const { game } = slot();
  const result = box(simulate(game));
  const ids = ["z-last-by-key", "middle", "a-first-by-key"];
  await Promise.all(
    ids.map((id, i) =>
      db.put("record:" + id, {
        teams: game.teams,
        box: { ...result, id },
        seasonId: i === 1 ? "season" : "",
      }),
    ),
  );
  await db.db.close();
  const restored = await openStore("icechronology");
  try {
    expect(restored.error).toBe("");
    expect(restored.data.history.map((row) => row.box.id)).toEqual([...ids].reverse());
  } finally {
    await restored.db.remove();
  }
});

it("round trips managed inputs and checkpoints through periods and a final without changing results", () => {
  const entry = slot();
  const g = entry.game;
  setManager(g, 0);
  expect(coach(g, 0, { breakout: "Chip" })).toBe(true);
  setManager(g, -1);
  const control = simulate(structuredClone(g));
  let ticks = 0;
  while (entry.game.phase !== "final" && ticks++ < 4000) {
    step(entry.game);
    if (entry.game.tick % 39 === 0 || entry.game.phase === "intermission") {
      entry.game = (decode(row("slot:demo", entry)) as Slot).game;
    }
  }
  expect(decode(row("slot:demo", entry))).toEqual({ ...entry, game: control });
});

it("validates season and career details against the scheduled clubs", () => {
  const teams = makeLeague("vault", 8);
  const s = createSeason({
    teams,
    id: "year",
    name: "Year One",
    seed: "schedule",
    days: 14,
    qualifiers: 4,
    managed: -1,
  });
  const f = s.games[0];
  const game = simulate(
    start(teams[f.away], teams[f.home], f.seed, { id: f.id, periodSeconds: 12, otSeconds: 6 }),
  );
  const result = box(game),
    next = finalize(s, result);
  const record = { box: result, teams: game.teams, seasonId: s.id };
  expect(decode(row("season:year", next))).toEqual(next);
  expect(decode(row("record:" + f.id, record))).toEqual(record);
  expect(() =>
    decode(row("record:" + f.id, { ...record, teams: game.teams.slice().reverse() })),
  ).toThrow();
  expect(() => decode(row("season:year", { ...next, version: 3 }))).toThrow();
  next.games[0].away = 22;
  expect(() => decode(row("season:year", next))).toThrow();
});

it("preserves new appearance fields and resumes earlier checkpoints without changing past events", () => {
  const teams = makeLeague("heritage");
  const t = teams[0];
  t.front = "City";
  t.sleeves = "Shoulders";
  const p = t.players[0];
  Object.assign(p, {
    muscle: 5,
    face: 29,
    helmet: "#254680",
    gloves: "#111122",
    skateLaces: "#204010",
  });
  expect(decode(row("teams", teams))).toEqual(teams);
  p.face = 30;
  expect(() => decode(row("teams", teams))).toThrow();
  p.face = 29;
  p.helmet = "unsafe";
  expect(() => decode(row("teams", teams))).toThrow();
  delete p.helmet;
  const g = start(teams[0], teams[1], "return", { id: "demo" });
  for (let i = 0; i < 40; i++) step(g);
  g.version = 1;
  const loaded = (
    decode(row("slot:demo", { game: g, seasonId: "", label: "Return", time: 1 })) as Slot
  ).game;
  step(loaded);
  expect(loaded.upgradedAt).toBe(40);
  expect(loaded.version).toBe(2);
  expect(loaded.events.slice(0, g.events.length)).toEqual(g.events);
});
