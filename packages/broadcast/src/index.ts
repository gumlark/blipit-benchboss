export { playHomeMusic } from "./homeMusic";
import type { GameEvent, Game } from "@blipit/engine";
import { createNarrator } from "@blipit/sports-core/sound";
import { createArena } from "./arena";
import { createWriter, type BroadcastMode } from "./writer";

export interface AudioSettings {
  mode: BroadcastMode;
  voice: number;
  crowd: number;
  effects: number;
  music: number;
  pa: number;
  chime: number;
  pack: boolean;
  fast: boolean;
  amongCrowd?: boolean;
}

export const defaultAudio: AudioSettings = {
  mode: "TV",
  voice: 0.88,
  crowd: 0.65,
  effects: 0.67,
  music: 0.42,
  pa: 0.53,
  chime: 0.6,
  pack: true,
  fast: false,
};
const names = { play_by_play: "Jules", color: "Mara", pa: "Arena" };
export function createBooth(onCaption: (text: string) => void) {
  let settings = defaultAudio,
    paused = false,
    disposed = false;
  let ctx: AudioContext | undefined, arena: ReturnType<typeof createArena> | undefined;
  const narrator = createNarrator("/voices/", (line) => {
    if (!disposed) onCaption(line ? names[line.speaker] + " · " + line.text : "");
  });
  const writer = createWriter(narrator.say);
  const unlock = () => {
    if (disposed || typeof AudioContext === "undefined") return;
    try {
      ctx ??= new AudioContext();
      if (ctx.state !== "running") void ctx.resume().catch(() => {});
      if (!arena) {
        arena = createArena(ctx);
        arena.configure(settings);
        if (paused) arena.pause(paused);
        narrator.connect(arena.mixer.inputs);
      }
    } catch {
      /* Device voices and captions still work when Web Audio is disabled. */
    }
  };
  return {
    unlock,
    configure(options: AudioSettings) {
      if (options.mode !== settings.mode || options.fast !== settings.fast) narrator.stop();
      settings = { ...options };
      narrator.configure({ ...settings, voice: settings.mode === "Off" ? 0 : settings.voice });
      arena?.configure(settings);
    },
    play(event: GameEvent, game: Game) {
      if (disposed || paused) return;
      arena?.play(event, settings.fast);
      writer(event, game, settings.mode, settings.fast);
    },
    chime() {
      if (settings.chime > 0) {
        unlock();
        arena?.chime(settings.chime);
      }
    },
    pause(value: boolean) {
      if (value === paused) return;
      paused = value;
      narrator.pause(value);
      arena?.pause(value);
    },
    dispose() {
      disposed = true;
      narrator.dispose();
      arena?.dispose();
      void ctx?.close().catch(() => {});
    },
  };
}
export { createWriter, location, clockCall } from "./writer";
