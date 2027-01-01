import {
  createRecordedVoice,
  createSavedVoices,
  createVoiceLibrary,
  type Speaker,
} from "@gumlark/blipit-voices";
import { analysis, calls } from "./lexicon";

type Line = { speaker: Speaker; text: string };

// Private listening script only. Never substitute these names on the live bank.
export const rehearsal: readonly Line[] = [
  {
    speaker: "play_by_play",
    text: "Jim, the ice is clean, the sticks are taped, and it's BlipIt Bench Boss Hockey!",
  },
  { speaker: "color", text: analysis.start[2] },
  { speaker: "play_by_play", text: calls.save[0] },
  { speaker: "play_by_play", text: calls.goal[5] },
  { speaker: "color", text: analysis.goal[4] },
];

// Use the caller's unlocked booth input. The rink PA stays on its own channel.
export async function rehearse(
  booth: AudioNode,
  style: "television" | "radio",
  caption: (text: string) => void,
  signal: AbortSignal,
) {
  if (signal.aborted || booth.context.state !== "running") return false;
  const saved = createSavedVoices({ cacheName: "hockey-private-rehearsal", put: async () => {} });
  const library = createVoiceLibrary("/hockey-review/", {
    saved: saved.has,
    enoughSaved: rehearsal.length,
  });
  const voice = createRecordedVoice(library, saved, () => booth, { keep: false });
  try {
    await voice.warm();
    if (signal.aborted || !library.covers(style)) return false;
    const lines = rehearsal.map((line) => ({
      ...line,
      clips: library.find(line.speaker, line.text),
    }));
    if (lines.some((line) => !line.clips)) return false;
    for (const { speaker, text, clips } of lines) {
      if (signal.aborted || !clips) return false;
      caption((speaker === "color" ? "Jim" : "Walt") + " · " + text);
      if (!(await voice.speak({ clips, within: 580 }, signal))) return false;
    }
    return true;
  } finally {
    voice.dispose();
    caption("");
  }
}
