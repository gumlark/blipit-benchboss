import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { coach, start, step } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { findClips, type Cue, type VoiceManifest } from "@blipit/sports-core/sound";
import { createBooth, defaultAudio, pregameLineup, type PregameStep } from "./index";
import { pregameCues } from "./pregame";
import { calls, surname } from "./lexicon";

const manifest: VoiceManifest = JSON.parse(
  readFileSync(new URL("../../../public/voices/manifest.json", import.meta.url), "utf8"),
);
const opening = (seed = "winter0") => {
  const [away, home] = makeLeague();
  return start(away, home, seed, { managed: 1 });
};
const seconds = (lines: Cue[]) =>
  lines.reduce((total, { speaker, parts }) => {
    const clips = findClips(manifest, speaker, parts);
    expect(clips).toHaveLength(parts.length);
    return total + clips!.reduce((sum, clip) => sum + clip[2] / 24000, 0);
  }, 0);

afterEach(() => vi.useRealTimers());

it("fits the full and brief introductions inside the cards using the actual recordings", () => {
  const slots: [PregameStep, number, number][] = [
    ["welcome", 8, 4],
    ["goalies", 7, 5],
    ["away", 11, 5.5],
    ["home", 11, 5.5],
    ["handoff", 4.5, 2],
  ];
  const themes = ["Classic", "Whimsical", "Sci-fi"];
  for (let i = 0; i < 24; i++) {
    const seed = "intro-" + i;
    const clubs = makeLeague(seed, 16, themes[i % themes.length]);
    const a = (i * 2) % 16;
    const g = start(clubs[a], clubs[a + 1], seed);
    const before = structuredClone(g);
    for (const [key, full, brief] of slots) {
      const normal = pregameCues(g, key);
      const quick = pregameCues(g, key, false, true);
      const normalLength = seconds(normal);
      const shortLength = seconds(quick);
      expect(normalLength).toBeLessThan(full);
      expect(shortLength).toBeLessThan(brief);
      expect(normalLength).toBeGreaterThan(shortLength);
    }
    expect(g).toEqual(before);
  }
});

it("calls the chosen goalie and base five, including late manager changes", () => {
  const g = opening();
  const [away, home] = g.teams;
  expect(coach(g, 1, { line: 3, pair: 1, goalie: 19 })).toBe(true);
  const before = structuredClone(g);
  const players = [9, 10, 11, 14, 15, 19].map((i) => home.players[i]);
  const names = players.map((p) => surname(p.name));
  expect(pregameLineup(g)[1]).toEqual(players);
  const goalies = pregameCues(g, "goalies", true);
  expect(goalies[0].parts).toEqual([
    calls.goalie[0],
    calls.away[1],
    surname(away.players[away.starter].name),
    calls.home[0],
    names[5],
  ]);
  const full = pregameCues(g, "home")[0];
  expect(full.parts).toEqual([
    home.name + ".",
    calls.middle[0],
    names[0],
    calls.left[0],
    names[1],
    calls.right[0],
    names[2],
    calls.defense[1],
    names[3],
    names[4],
  ]);
  const replacement = pregameCues(g, "home", true);
  expect(replacement[0].parts).toEqual([calls.change[1], home.name + ".", ...names.slice(0, 5)]);
  expect(seconds(goalies)).toBeLessThan(5);
  expect(seconds(replacement)).toBeLessThan(7);
  expect(g).toEqual(before);
  step(g);
  expect(g.active[1].map((i) => home.players[i % 20])).toEqual(players);
  expect(pregameCues(g, "welcome")).toEqual([]);
});

it("keeps all recorded names on an unknown club, and retains custom names for local speech", () => {
  const g = opening();
  g.teams[0].name = "Fir Shoals";
  const lead = pregameCues(g, "away")[0];
  expect(lead.parts[0]).toBe("Fir Shoals.");
  expect(findClips(manifest, lead.speaker, lead.parts)).toBeNull();
  expect(lead.fallback?.slice(1)).toEqual(lead.parts.slice(1));
  expect(findClips(manifest, lead.speaker, lead.fallback!)).toHaveLength(lead.parts.length);
  g.teams[0].players[0].name = "Alex Kinsley";
  const custom = pregameCues(g, "away")[0];
  expect(custom.parts).toContain("Kinsley.");
  expect(custom.fallback).toContain("Kinsley.");
});

it("holds a greeting through pause, cancels the remaining names and yields to the actual draw", async () => {
  vi.useFakeTimers();
  const g = opening();
  const heard: string[] = [];
  const booth = createBooth((text) => {
    if (text) heard.push(text);
  });
  booth.configure({ ...defaultAudio, mode: "Radio" });
  booth.pregame(g, "welcome");
  expect(heard).toEqual(["Arena · Welcome, hockey fans!"]);
  booth.pause(true);
  await vi.advanceTimersByTimeAsync(10000);
  expect(heard).toHaveLength(1);
  booth.pause(false);
  await vi.advanceTimersByTimeAsync(3000);
  expect(heard[1]).toContain("On the road, " + g.teams[0].name);
  booth.pregame(g, "goalies");
  expect(heard.at(-1)).toContain(surname(g.teams[1].players[g.coaches[1].goalie].name));
  booth.pregame(g, "cancel");
  await vi.advanceTimersByTimeAsync(10000);
  expect(heard).toHaveLength(3);
  while (g.phase !== "play") step(g);
  booth.play(g.events.at(-1)!, g);
  expect(heard).toHaveLength(4);
  expect(heard.at(-1)).toMatch(/Going (left|right) to /);
  booth.dispose();
});

it("defers only the latest revised card and silences cancelled, fast, off and disposed calls", () => {
  const g = opening();
  const heard: string[] = [];
  const booth = createBooth((text) => {
    if (text) heard.push(text);
  });
  booth.pause(true);
  booth.pregame(g, "welcome");
  booth.pregame(g, "home", true);
  expect(heard).toEqual([]);
  expect(coach(g, 1, { line: 2 })).toBe(true);
  booth.pause(false);
  expect(heard[0]).toContain(calls.change[1]);
  expect(heard[0]).toContain(surname(g.teams[1].players[6].name));
  booth.pause(true);
  booth.pregame(g, "goalies", true);
  booth.pregame(g, "cancel");
  booth.pause(false);
  booth.configure({ ...defaultAudio, fast: true });
  booth.pregame(g, "welcome");
  booth.configure({ ...defaultAudio, mode: "Off" });
  booth.pregame(g, "away");
  booth.configure(defaultAudio);
  booth.dispose();
  booth.pregame(g, "home");
  expect(heard).toHaveLength(1);
});
