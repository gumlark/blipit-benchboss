export { playHomeMusic } from "./homeMusic";
import type { GameEvent, Game } from "@blipit/engine";
import { createNarrator } from "@blipit/sports-core/sound";
import { createArena } from "./arena";
import { createWriter, type BroadcastMode } from "./writer";
import { pregameCues, type PregameStep } from "./pregame";
export { pregameLineup, type PregameStep } from "./pregame";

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
  /** Presentation speed, supplied by the running match. */
  speed?: number;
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
  let introducing = false;
  let deferred: (() => void) | undefined;
  const cancelPregame = () => {
    deferred = undefined;
    if (introducing) narrator.stop();
    introducing = false;
  };
  function pregame(game: Game, step: PregameStep, changed = false, brief = false) {
    if (disposed) return;
    cancelPregame();
    if (step === "cancel" || settings.fast || settings.mode === "Off" || game.tick) return;
    if (paused) {
      // A coach may change the starters several times in a single panel.
      // Only the last committed selection is current when the show resumes.
      deferred = () => pregame(game, step, changed, brief);
      return;
    }
    const lines = pregameCues(game, step, changed, brief);
    if (!lines.length) return;
    introducing = true;
    if (step === "welcome" && game.events[0]?.kind === "start")
      arena?.play(game.events[0], false, game);
    narrator.say(lines);
  }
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
      if (options.mode !== settings.mode || options.fast !== settings.fast) {
        deferred = undefined;
        introducing = false;
        narrator.stop();
      }
      settings = { ...options };
      narrator.configure({ ...settings, voice: settings.mode === "Off" ? 0 : settings.voice });
      arena?.configure(settings);
    },
    pregame,
    skip() {
      arena?.skip();
    },
    play(event: GameEvent, game: Game) {
      if (disposed || paused) return;
      if (introducing && event.kind === "start") return;
      cancelPregame();
      arena?.play(event, settings.fast, game);
      writer(event, game, settings.mode, settings.fast);
    },
    chime() {
      if (settings.chime > 0) {
        unlock();
        arena?.chime(settings.chime);
      }
    },
    pause(value: boolean) {
      if (disposed || value === paused) return;
      paused = value;
      narrator.pause(value);
      arena?.pause(value);
      if (!value) deferred?.();
    },
    dispose() {
      disposed = true;
      deferred = undefined;
      narrator.dispose();
      arena?.dispose();
      void ctx?.close().catch(() => {});
    },
  };
}
export { createWriter, location, clockCall } from "./writer";
