import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import type { GameEvent } from "@blipit/engine";
import { start, step } from "@blipit/engine";
import { makeLeague, last, nicknames } from "@blipit/league";
import { createNarrator, findClips, type VoiceManifest } from "@blipit/sports-core/sound";
import { createBooth, createWriter, defaultAudio, location } from "./index";
import {
  analysis,
  calls,
  goalieCalls,
  minutes,
  publicAddress,
  seconds,
  surname,
  teamScore,
} from "./lexicon";
import { foley } from "./arena";

const [away, home] = makeLeague("studio");
const fixture = () => start(away, home, "studio");
const draw: GameEvent = {
  tick: 12,
  period: 2,
  clock: 212,
  score: [1, 1],
  kind: "faceoff",
  player: 3,
  other: 20,
  side: 0,
  text: "",
  x: 0,
  y: 0,
};
const goal: GameEvent = { ...draw, tick: 22, kind: "goal", score: [2, 1], x: -89 };
const manifest = JSON.parse(
  readFileSync(new URL("../../../public/voices/manifest.json", import.meta.url), "utf8"),
) as VoiceManifest;
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("records every script, generated name, score and clock segment", () => {
  const lead = [
    ...Object.values(calls).flat(),
    ...Object.values(goalieCalls).flat(),
    ...last.map(surname),
    ...nicknames.flat().map((n) => n + "."),
  ];
  for (let i = 0; i < 21; i++) {
    lead.push(teamScore(0, i), teamScore(1, i));
    if (i) lead.push(minutes(i));
  }
  for (let i = 0; i < 60; i++) lead.push(seconds(i));
  expect(findClips(manifest, "play_by_play", lead)).toHaveLength(lead.length);
  expect(findClips(manifest, "color", Object.values(analysis).flat())).not.toBeNull();
  expect(findClips(manifest, "pa", Object.values(publicAddress).flat())).not.toBeNull();
  expect(findClips(manifest, "play_by_play", ["A custom name"])).toBeNull();
  for (const bank of manifest.banks) {
    const bytes = readFileSync(new URL("../../../public/voices/" + bank, import.meta.url));
    expect(bytes.length).toBeGreaterThan(12_000);
    expect(bytes.length).toBeLessThan(1_000_000);
  }
});
it("orients radio by period, uses the faceoff winner and event clock", () => {
  const game = fixture();
  const text = createWriter()(draw, game, "Radio")[0].parts.join(" ");
  expect(text).toContain(surname(away.players[3].name));
  expect(text).toContain(away.name);
  expect(text).toContain("right to left");
  expect(text).toContain("three minutes, thirty two seconds left.");
  expect(location({ ...draw, period: 3, y: 20, x: 44 })).toMatchObject({
    lane: "right",
    zone: "attack",
  });
  expect(location({ ...draw, y: 20, x: 44 })).toMatchObject({ lane: "left", zone: "defense" });
  expect(createWriter()(draw, game, "TV")[0].parts.join(" ")).not.toContain("seconds");
});
it("names the goalie playing a live puck behind the net without attacking analysis", () => {
  const [a, b] = makeLeague();
  // The keeper releases from behind the goal at tick 388.
  const game = start(a, b, "rush-3");
  const release = () =>
    game.events.find(
      (e) => e.player % 20 >= 18 && Math.abs(e.x) > 89 && (e.kind === "pass" || e.kind === "dump"),
    );
  while (game.tick < 2000 && !release()) step(game);
  const event = release()!;
  expect(event).toBeDefined();
  for (const mode of ["TV", "Radio"] as const) {
    const writer = createWriter();
    const pickup: GameEvent = { ...event, tick: event.tick - 2, kind: "carry" };
    expect(writer(pickup, game, mode)).toEqual([]);
    const [lead, reply] = writer(event, game, mode);
    expect(lead.parts[0]).toBe(surname(game.teams[event.side].players[event.player % 20].name));
    expect(lead.parts[1]).toMatch(/behind the (goal|net)/);
    expect(reply.speaker).toBe("color");
    expect(analysis.keeper).toContain(reply.parts[0]);
    expect(findClips(manifest, lead.speaker, lead.parts)).not.toBeNull();
    expect(writer(event, game, mode, true)).toEqual([]);
  }
});
it("distinguishes a goalie rim from a skater dumping the puck in", () => {
  const writer = createWriter(),
    game = fixture();
  const rim: GameEvent = { ...draw, kind: "dump", player: 19, x: 97 };
  expect(goalieCalls.rim).toContain(writer(rim, game, "Radio")[0].parts[1]);
  expect(goalieCalls.bank).toContain(writer({ ...rim, x: 88 }, game, "TV")[0].parts[1]);
  expect(goalieCalls.outlet).toContain(
    writer({ ...rim, x: 86, kind: "pass" }, game, "TV")[0].parts[1],
  );
  expect(calls.dump).toContain(writer({ ...rim, x: -9, player: 4 }, game, "TV")[0].parts[1]);
});
it("uses the current goal and score, suppresses chatter at fast speed, rotates calls", () => {
  const game = fixture(),
    writer = createWriter();
  game.goals = [{ period: 2, clock: 212, type: "SH", player: 3, helpers: [] }];
  const spoken = writer(goal, game, "Radio");
  expect(spoken[0].parts.join(" ")).toMatch(/shorthanded|on the kill/);
  expect(spoken[0].parts.join(" ")).toContain("Visitors, two. Home team, one.");
  expect(spoken[1].speaker).toBe("color");
  expect(writer(draw, game, "Radio", true)).toEqual([]);
  expect(writer(goal, game, "TV", true)).toHaveLength(1);
  const rotation = new Set(
    Array.from({ length: calls.faceoff.length }, () => writer(draw, game, "TV")[0].parts[1]),
  );
  expect(rotation.size).toBe(calls.faceoff.length);
});
it("records a custom-club alternative and falls through to exact captions without sound", () => {
  const game = fixture();
  game.teams[0].name = "Skating Chocolates";
  const lead = createWriter()(goal, game, "TV")[0];
  expect(lead.parts).toContain("Skating Chocolates.");
  expect(findClips(manifest, lead.speaker, lead.fallback!)).not.toBeNull();
  const captions: string[] = [];
  const booth = createBooth((t) => captions.push(t));
  booth.configure({ ...defaultAudio, voice: 0, pa: 0 });
  booth.play(draw, game);
  booth.pause(true);
  booth.play(goal, game);
  expect(captions.at(-1)).not.toContain("Chocolates");
  booth.pause(false);
  booth.play(goal, game);
  expect(captions.at(-1)).toContain("Skating Chocolates");
  booth.dispose();
});
it("keeps the greeting short and gives the opening draw the air", () => {
  const game = fixture(),
    writer = createWriter();
  const hello = writer(game.events[0], game, "Radio");
  expect(hello).toHaveLength(1);
  expect(hello[0].parts).toHaveLength(1);
  expect(hello[0].parts[0]).toContain("BlipIt Bench Boss Hockey");
  const opening = writer({ ...draw, period: 1, tick: 10, clock: 1200 }, game, "Radio");
  expect(opening[0].priority).toBeGreaterThan(hello[0].priority);
  expect(opening[0].parts[0]).toBe(surname(away.players[3].name));
  expect(opening[0].parts.join(" ")).not.toContain("seconds");
});
it("calls a missed shot hitting the boards but never after a save or block", () => {
  const game = fixture(),
    writer = createWriter();
  const shot: GameEvent = { ...draw, kind: "shot" };
  const boards: GameEvent = { ...draw, kind: "boards", tick: 15 };
  writer(shot, game, "TV");
  const missed = writer(boards, game, "TV");
  expect(missed[0].parts).toHaveLength(1);
  expect(missed[0].continueAfter).toBe(surname(away.players[3].name));
  expect(calls.wide).toContain(missed[0].parts.at(-1));
  for (const kind of ["save", "block", "post"] as const) {
    writer(shot, game, "TV");
    writer({ ...draw, kind, tick: 14 }, game, "TV");
    expect(writer(boards, game, "TV")).toEqual([]);
  }
});
it("keeps the shooter in the result when the booth skipped the attempt", () => {
  const game = fixture();
  const writer = createWriter((lines) => lines[0]?.priority >= 3);
  expect(writer({ ...draw, kind: "shot" }, game, "Radio")).toHaveLength(0);
  const result = writer({ ...draw, tick: 14, kind: "boards" }, game, "Radio")[0];
  expect(result.parts[0]).toBe(surname(away.players[3].name));
  expect(result.continueAfter).toBeUndefined();
});
it.each(["TV", "Radio"] as const)("joins an accepted close shot and its result in %s", (mode) => {
  const game = fixture();
  const writer = createWriter();
  const shot: GameEvent = { ...draw, kind: "shot", tick: 20 };
  const name = surname(away.players[shot.player].name);
  writer(shot, game, mode);
  const [result] = writer(goal, game, mode);
  expect(result.afterClip?.fragment).toBe(name);
  expect(calls.goal).toContain(result.afterClip?.parts[0]);
  expect(result.afterClip?.parts).not.toContain(name);
  expect(result.parts[0]).toBe(name);
  for (const kind of ["save", "block", "post", "goal"] as const) {
    writer(shot, game, mode);
    const [other] = writer({ ...goal, kind, player: kind === "save" ? 38 : 4 }, game, mode);
    expect(other.afterClip?.fragment).toBe(name);
    expect(other.afterClip?.parts).toEqual(other.parts);
    if (kind !== "post")
      expect(other.parts[0]).toBe(
        surname((kind === "save" ? home.players[18] : away.players[4]).name),
      );
  }
});
it("keeps the complete goal call on an unplayed, stale, switched or winning shot", () => {
  const game = fixture();
  const shot: GameEvent = { ...draw, kind: "shot", tick: 20 };
  for (const reason of ["skipped", "stale", "switched", "winning"]) {
    const writer = createWriter((cues) => reason !== "skipped" || cues[0].priority >= 3);
    writer({ ...shot, tick: reason === "stale" ? 10 : 20 }, game, "TV");
    const [result] = writer(
      goal,
      reason === "winning" ? { ...game, phase: "final" } : game,
      reason === "switched" ? "Radio" : "TV",
    );
    expect(result.continueAfter).toBeUndefined();
    expect(result.afterClip).toBeUndefined();
    expect(result.parts[0]).toBe(surname(away.players[goal.player].name));
  }
});

it("announces a caption-only goal immediately with the scorer before automatic replay", async () => {
  vi.useFakeTimers();
  const log: string[] = [];
  const narrator = createNarrator("/", (line) => {
    if (line) log.push(line.text);
  });
  narrator.configure({ voice: 0, pa: 0, pack: false });
  const write = createWriter(narrator.say);
  const game = fixture();
  write({ ...draw, tick: 20, kind: "shot" }, game, "TV");
  await vi.advanceTimersByTimeAsync(400);
  const [outcome] = write(goal, game, "TV");
  expect(log).toHaveLength(2);
  expect(log.at(-1)).toBe(outcome.parts.join(" "));
  expect(outcome.parts[0]).toBe(surname(away.players[3].name));
  expect(calls.goal).toContain(outcome.parts[1]);
  narrator.dispose();
});

it("lets an opening name finish before an immediate result, but yields to a goal", async () => {
  vi.useFakeTimers();
  const spoken: string[] = [];
  const narrator = createNarrator("/", (line) => {
    if (line) spoken.push(line.text);
  });
  const shot = { speaker: "play_by_play" as const, parts: ["Toma.", "Shoots!"], priority: 2 };
  const result = { ...shot, parts: ["Wide."], continueAfter: "Toma.", priority: 3 };
  narrator.say([shot]);
  narrator.say([result]);
  expect(spoken).toEqual(["Toma. Shoots!"]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(spoken).toEqual(["Toma. Shoots!", "Wide."]);
  narrator.say([shot]);
  narrator.say([result]);
  narrator.say([{ ...shot, parts: ["Scores!"], priority: 5 }]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(spoken.slice(2)).toEqual(["Toma. Shoots!", "Scores!"]);
  narrator.dispose();
});
it("returns to rink-specific analysis during sustained passing and retries rejected turns", () => {
  const game = fixture();
  let available = false;
  const writer = createWriter(() => available);
  const pass: GameEvent = { ...draw, kind: "pass", tick: 110, x: -60 };
  expect(writer(pass, game, "TV")).toHaveLength(0);
  available = true;
  const line = writer({ ...pass, tick: 115 }, game, "TV");
  expect(line[0].speaker).toBe("color");
  expect(analysis.attack).toContain(line[0].parts[0]);
  expect(writer({ ...pass, tick: 120 }, game, "TV").some((cue) => cue.speaker === "color")).toBe(
    false,
  );
});
it("an urgent call replaces a live one, then hands off to color without retaining stale lines", async () => {
  vi.useFakeTimers();
  const log: string[] = [];
  const narrator = createNarrator("/", (line) => {
    if (line) log.push(line.text);
  });
  const lead = { priority: 1, speaker: "play_by_play" as const, parts: ["Has it."] };
  narrator.say([lead]);
  narrator.say([
    { ...lead, priority: 5, parts: ["Goal!"] },
    { ...lead, speaker: "color", parts: ["A hat trick."] },
  ]);
  narrator.say([lead]);
  narrator.pause(true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(log).toEqual(["Has it.", "Goal!"]);
  narrator.pause(false);
  await vi.advanceTimersByTimeAsync(5000);
  expect(log).toEqual(["Has it.", "Goal!", "A hat trick."]);
  narrator.dispose();
});
it("ignores a missing pack, sends the exact caption to local speech and cancels when muted", async () => {
  const speak = vi.fn(),
    cancel = vi.fn(),
    caption = vi.fn();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  vi.stubGlobal("speechSynthesis", {
    speak,
    cancel,
    resume: vi.fn(),
    getVoices: () => [{ localService: true, name: "Guy", lang: "en-US" }],
  });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  const narrator = createNarrator("/", caption);
  const node = { context: { state: "running" } } as AudioNode;
  narrator.connect({ booth: node, pa: node });
  narrator.say([{ speaker: "play_by_play", parts: ["Slides it over."], priority: 1 }]);
  await vi.waitFor(() => expect(speak).toHaveBeenCalled());
  expect(speak.mock.calls[0][0].text).toBe(caption.mock.calls[0][0].text);
  narrator.configure({ voice: 0, pack: false, pa: 0 });
  expect(cancel).toHaveBeenCalled();
  narrator.dispose();
});
it("produces non-silent, unclipped rink effects", () => {
  for (const effect of [
    "stick",
    "horn",
    "whistle",
    "post",
    "skate",
    "hit",
    "wall",
    "chime",
    "pad",
    "shot",
    "buzzer",
  ] as const) {
    const wave = foley(effect, 1);
    const peak = wave.reduce((p, s) => Math.max(p, Math.abs(s)), 0);
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThan(1);
    expect(wave.at(-1)).toBeCloseTo(0);
  }
});
