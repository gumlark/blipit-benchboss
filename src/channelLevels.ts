import type { Prefs } from "./store";

export const channels = [
  ["voice", "Voice"],
  ["music", "Music"],
  ["crowd", "Crowd"],
  ["effects", "Ice sounds", "Ice sounds and effects volume"],
  ["pa", "Arena PA"],
  ["chime", "Alerts", "Alerts and chime volume"],
] as const;
type Audio = Prefs["audio"];
type ChannelId = (typeof channels)[number][0];

// Shared by the toolbar and both mixers. Keep a tab-local level when a
// browser disallows storage, including when reads work but writes fail.
const memory = new Map<ChannelId, { level: number; persisted: boolean }>();
function remember(id: ChannelId, level: number) {
  try {
    localStorage.setItem("ice:settings:unmute:" + id, String(level));
    memory.set(id, { level, persisted: true });
  } catch {
    memory.set(id, { level, persisted: false });
  }
}
function restore(id: ChannelId) {
  const local = memory.get(id);
  if (local && !local.persisted) return local.level;
  try {
    const saved = Number(localStorage.getItem("ice:settings:unmute:" + id));
    if (saved >= 0.01 && saved <= 1) return saved;
  } catch {
    if (local) return local.level;
  }
  return 0.75;
}

export function setChannel(audio: Audio, id: ChannelId, percent: number, muted: boolean): Audio {
  let level = muted ? 0 : percent / 100;
  if (level === 0 && audio[id] > 0) remember(id, audio[id]);
  else if (!muted && level === 0 && audio[id] === 0) level = restore(id);
  return { ...audio, [id]: level };
}

export function toggleVoice(audio: Audio): Audio {
  return setChannel(audio, "voice", 0, audio.voice > 0);
}
