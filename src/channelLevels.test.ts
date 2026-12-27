import { afterEach, expect, it, vi } from "vitest";
import { defaultAudio } from "@blipit/broadcast";
import { channels, setChannel, toggleVoice } from "./channelLevels";

afterEach(() => {
  vi.unstubAllGlobals();
});

function storage() {
  const saved = new Map<string, string>();
  const store = {
    getItem: vi.fn((key: string) => saved.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => saved.set(key, value)),
  };
  vi.stubGlobal("localStorage", store);
  return store;
}

it("restores a mixer's exact voice level from the quick button, and vice versa", () => {
  storage();
  const quiet = { ...defaultAudio, voice: 0.19, mode: "Radio" as const };
  const muted = toggleVoice(quiet);
  expect(muted).toEqual({ ...quiet, voice: 0 });
  expect(setChannel(muted, "voice", 0, false)).toEqual(quiet);
  const louder = setChannel(quiet, "voice", 87, false);
  expect(toggleVoice(setChannel(louder, "voice", 87, true))).toEqual(louder);
  expect(quiet.voice).toBe(0.19);
});

it("keeps all six levels separate, including a slider muted at zero", () => {
  storage();
  let mix = defaultAudio;
  for (const [i, [id]] of channels.entries()) {
    mix = setChannel(mix, id, i + 1, false);
    mix = setChannel(mix, id, 0, false);
    expect(mix[id]).toBe(0);
  }
  for (const [i, [id]] of channels.entries()) {
    mix = setChannel(mix, id, 0, false);
    expect(mix[id]).toBe((i + 1) / 100);
  }
});

it("uses a safe fallback on corrupted memory and keeps the last mute after a denied write", () => {
  const store = storage();
  const off = setChannel(defaultAudio, "music", 0, true);
  for (const invalid of ["", "Infinity", "NaN", "-1", "12"]) {
    store.setItem("ice:settings:unmute:music", invalid);
    expect(setChannel(off, "music", 0, false).music).toBe(0.75);
  }
  store.setItem("ice:settings:unmute:voice", "0.33");
  const deny = () => {
    throw Error("Blocked");
  };
  store.setItem.mockImplementation(deny);
  const muted = toggleVoice({ ...defaultAudio, voice: 0.74 });
  expect(toggleVoice(muted).voice).toBe(0.74);
  store.getItem.mockImplementation(deny);
  expect(setChannel(muted, "voice", 0, false).voice).toBe(0.74);
  expect(setChannel(off, "music", 0, false).music).toBe(defaultAudio.music);
});
