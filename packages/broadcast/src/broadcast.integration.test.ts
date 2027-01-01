import { draw, goal } from "../test/events";
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import type { GameEvent } from "@blipit/engine";
import { start, step } from "@blipit/engine";
import { makeLeague, last, nicknames } from "@blipit/league";
import { createNarrator, findClips, type VoiceManifest } from "@blipit/sports-core/sound";
import { createBooth, createWriter, defaultAudio } from "./index";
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

const [away, home] = makeLeague("studio");
const fixture = () => start(away, home, "studio");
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
