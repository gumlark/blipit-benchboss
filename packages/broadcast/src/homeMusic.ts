// SPDX-License-Identifier: GPL-3.0-only
// “First Shift” — original music, arrangement and synthesis for BlipIt Hockey
// Dynasty, under the project license. All instruments are generated below.
// No samples, recorded performances or downloads are used.
import { afterStudioIntro } from "@blipit/sports-core/studio";

const rate = 24000,
  beat = 12000,
  length = beat * 4 * 32;
const tau = Math.PI * 2;
// Root and right-hand voicings in D. Each phrase spans two bars.
const chords = {
  D: [38, 54, 57, 62],
  A: [33, 52, 57, 61],
  Bm: [35, 54, 59, 62],
  G: [31, 55, 59, 62],
  Em: [40, 55, 59, 64],
  Fsm: [42, 57, 61, 66],
};
const changes = [
  "D",
  "G",
  "Bm",
  "A",
  "D",
  "G",
  "Em",
  "A",
  "D",
  "A",
  "Bm",
  "G",
  "D",
  "G",
  "A",
  "A",
  "Bm",
  "Fsm",
  "G",
  "D",
  "Em",
  "Bm",
  "G",
  "A",
  "D",
  "G",
  "Bm",
  "A",
  "D",
  "G",
  "Em",
  "A",
] as const;
// MIDI pitch, beat, gate. The last phrase leads back into the downbeat.
type Phrase = readonly [number, number, number][];
const call: Phrase = [
  [62, 0, 0.67],
  [66, 0.75, 0.35],
  [69, 1.5, 0.9],
  [66, 3, 0.4],
  [64, 3.5, 0.33],
  [62, 4, 1.2],
  [59, 5.5, 0.5],
  [62, 6.25, 0.32],
  [67, 7, 0.7],
];
const answer: Phrase = [
  [66, 0, 0.9],
  [62, 1.5, 0.4],
  [66, 2, 0.4],
  [69, 2.75, 0.36],
  [71, 3.5, 0.86],
  [69, 4.5, 0.4],
  [64, 5, 1.35],
  [61, 7, 0.41],
  [64, 7.5, 0.32],
];
const lift: Phrase = [
  [64, 0, 0.64],
  [67, 0.75, 0.35],
  [71, 1.5, 1.26],
  [69, 3, 0.39],
  [67, 3.5, 0.35],
  [64, 4, 1.1],
  [61, 5.5, 0.4],
  [64, 6, 0.45],
  [69, 6.75, 0.82],
];
const high: Phrase = [
  [74, 0, 1.22],
  [69, 1.5, 0.4],
  [66, 2, 0.78],
  [64, 3, 0.4],
  [62, 3.5, 0.42],
  [64, 4.5, 0.6],
  [69, 5.5, 0.4],
  [73, 6.25, 0.3],
  [69, 7, 0.7],
];
const fall: Phrase = [
  [71, 0, 0.74],
  [69, 1, 0.35],
  [66, 1.5, 1.1],
  [64, 3, 0.5],
  [62, 3.5, 0.7],
  [59, 4.5, 0.42],
  [62, 5, 1.5],
  [67, 7, 0.7],
];
const turn: Phrase = [
  [69, 0, 0.72],
  [73, 1, 0.33],
  [76, 1.5, 1.05],
  [73, 3, 0.42],
  [69, 3.5, 1.4],
  [64, 5, 0.62],
  [61, 6, 0.54],
  [64, 6.75, 0.4],
  [69, 7.5, 0.35],
];
const middle: Phrase = [
  [59, 0, 1.3],
  [62, 1.5, 0.64],
  [66, 2.5, 1.15],
  [61, 4, 0.93],
  [57, 5.25, 0.46],
  [61, 6, 1.6],
];
const bridge: Phrase = [
  [59, 0, 1.6],
  [62, 2, 0.7],
  [67, 3, 0.85],
  [66, 4, 1.2],
  [62, 5.5, 0.4],
  [57, 6, 1.25],
];
const phrases: Phrase[] = [
  call,
  answer,
  call,
  lift,
  high,
  fall,
  call,
  turn,
  middle,
  bridge,
  [],
  lift,
  call,
  answer,
  call,
  turn,
];

type Voice = "organ" | "lead" | "bass" | "kick" | "hat" | "snare";
function instrument(voice: Voice, note: number) {
  const sound = new Float32Array(beat * 2);
  const pitch = (tau * 440 * 2 ** ((note - 69) / 12)) / rate;
  let seed = 731,
    prev = 0;
  for (let i = 0; i < sound.length; i++) {
    const t = i / rate;
    if (voice === "kick")
      sound[i] = Math.sin(tau * (53 * t + 1.6 * (1 - Math.exp(-84 * t)))) * Math.exp(-14 * t);
    else if (voice === "snare" || voice === "hat") {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = seed / 2147483648 - 1;
      sound[i] =
        voice === "snare"
          ? (noise - 0.35 * prev) * 0.65 * Math.exp(-16 * t) +
            Math.sin(tau * 187 * t) * 0.58 * Math.exp(-29 * t)
          : (noise - prev) * 0.65 * Math.exp(-48 * t);
      prev = noise;
    } else {
      const p = pitch * i;
      if (voice === "bass")
        sound[i] =
          (Math.sin(p) * 0.87 + Math.sin(2 * p) * 0.22 + Math.sin(3 * p) * 0.09) * Math.exp(-3 * t);
      if (voice === "organ")
        sound[i] =
          Math.sin(p) * 0.57 +
          Math.sin(2 * p) * 0.26 +
          Math.sin(3.008 * p) * 0.16 +
          Math.sin(p * 4) * 0.06;
      if (voice === "lead") {
        const q = p + Math.sin(t * 31) * Math.min(0.15, t * 0.45);
        sound[i] =
          (Math.sin(q) * 0.68 +
            Math.sin(2 * q) * 0.24 +
            Math.sin(3 * q) * 0.2 +
            Math.sin(4 * q) * 0.05) *
          Math.exp(-0.95 * t);
      }
    }
  }
  return sound;
}

/** Yield to the menu while arranging the buffer. Rendering tails modulo
 * its length lets the last bar decay over the first without a seam. */
export function* arrangeMusic(ctx: BaseAudioContext) {
  const buffer = ctx.createBuffer(2, length, rate);
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  const cache = new Map<string, Float32Array>();
  function* play(
    voice: Voice,
    note: number,
    when: number,
    duration: number,
    level: number,
    pan = 0,
  ) {
    const key = voice + note;
    let wave = cache.get(key);
    if (!wave) {
      wave = instrument(voice, note);
      cache.set(key, wave);
      yield;
    }
    const attack = voice === "organ" ? 320 : voice === "lead" ? 150 : voice === "bass" ? 60 : 8;
    const release = voice === "organ" ? 2400 : voice === "lead" ? 1800 : 720;
    const start = Math.round(when * beat),
      len = Math.min(wave.length, Math.round(duration * beat) + release);
    let j = start % length;
    for (let i = 0; i < len; i++) {
      const v = wave[i] * level * Math.min(1, i / attack, (len - i) / release);
      left[j] += v * (1 - pan);
      right[j] += v * (1 + pan);
      if (++j === length) j = 0;
    }
  }
  for (const [bar, chord] of changes.entries()) {
    const [root, ...keys] = chords[chord],
      t = bar * 4;
    const light = bar >= 16 && bar < 22;
    const full = bar >= 8 && !light;
    if (bar % 2 === 0)
      for (const [note, start, len] of phrases[bar / 2]) {
        yield* play("lead", note, t + start, len, light ? 0.092 : 0.134, -0.09);
        yield* play("lead", note, t + start + 0.75, len, 0.034, 0.62);
        if (bar >= 24) yield* play("organ", note - 12, t + start, len, 0.064, 0.16);
      }
    for (const [i, key] of keys.entries()) {
      const pan = (i - 1) * 0.47;
      for (const offset of light ? [0, 2] : [0, 1.5, 2.5, 3.5])
        yield* play(
          "organ",
          key,
          t + offset + i * 0.008,
          light ? 1.81 : offset === 0 ? 0.9 : 0.31,
          light ? 0.048 : 0.065,
          pan,
        );
    }
    for (const offset of light ? [0, 2] : [0, 0.75, 1.5, 2, 2.75, 3.5])
      yield* play(
        "bass",
        root + (offset === 2.75 ? 7 : offset === 3.5 ? 12 : 0),
        t + offset,
        light ? 1.45 : 0.44,
        0.215,
      );
    for (const offset of light ? [0] : full ? [0, 1.5, 2, 3.5] : [0, 2, 2.75])
      yield* play("kick", 0, t + offset, 0.49, 0.29);
    if (!light)
      for (const offset of [1, 3]) yield* play("snare", 0, t + offset + 0.016, 0.5, 0.188, 0.08);
    for (let i = 0; i < 8; i += light ? 2 : 1)
      yield* play("hat", 0, t + i / 2 + 0.009, 0.17, i % 2 ? 0.046 : 0.027, -0.33);
    if (bar % 8 === 7)
      for (const offset of [3.25, 3.5, 3.75])
        yield* play("snare", 0, t + offset, 0.18, (offset - 3) * 0.156, -0.13);
    if (bar % 2 === 1) yield;
  }
  return buffer;
}

const gestures = ["click", "pointerdown", "touchend", "keydown"] as const;
let active: (() => void) | undefined,
  theme: AudioBuffer | undefined,
  position = 0;
const volume = (level: number) => (Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0);

/** Mount one instance on Home. A replacement takes ownership immediately,
 * including during rapid navigation or a React development remount. */
export function playHomeMusic(initial: number): {
  setVolume: (next: number) => void;
  dispose: () => void;
} {
  active?.();
  if (typeof document === "undefined" || typeof window === "undefined")
    return { setVolume: () => {}, dispose: () => {} };
  let disposed = false,
    level = volume(initial),
    ready = false,
    hidden = false;
  let focused = document.hasFocus(),
    activated = !!navigator.userActivation?.hasBeenActive;
  let context: AudioContext | undefined,
    gain: GainNode | undefined,
    source: AudioBufferSourceNode | undefined;
  let suspended = false,
    startedAt = 0,
    render: ReturnType<typeof arrangeMusic> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const audible = () =>
    !disposed && ready && activated && level > 0 && focused && !hidden && !document.hidden;
  function fill() {
    timer = undefined;
    if (!audible() || !context || !gain || source) return;
    try {
      if (!theme) {
        render ??= arrangeMusic(context);
        const stage = render.next();
        if (!stage.done) {
          timer = setTimeout(fill, 0);
          return;
        }
        theme = stage.value;
        render = undefined;
      }
      const node = context.createBufferSource();
      node.buffer = theme;
      node.loop = true;
      node.connect(gain);
      startedAt = context.currentTime;
      node.start(0, position);
      source = node;
      gain.gain.setTargetAtTime(level, startedAt, position ? 0.09 : 0.036);
    } catch {
      dispose();
    }
  }
  function sync() {
    if (disposed) return;
    try {
      if (!audible()) {
        if (gain && context) {
          gain.gain.cancelScheduledValues(context.currentTime);
          gain.gain.setValueAtTime(0, context.currentTime);
          if (!suspended) void context.suspend().catch(() => {});
          suspended = true;
        }
        return;
      }
      if (!context) {
        const Audio =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        gain = context.createGain();
        gain.gain.value = 0;
        gain.connect(context.destination);
      }
      if (suspended || context.state !== "running") void context.resume().catch(() => {});
      suspended = false;
      if (source) gain?.gain.setTargetAtTime(level, context.currentTime, 0.044);
      else if (timer === undefined) timer = setTimeout(fill, 0);
    } catch {
      // Audio can be disabled or a device can reject the context.
      dispose();
    }
  }
  function gesture(event: Event) {
    if (!event.isTrusted && !navigator.userActivation?.hasBeenActive) return;
    activated = true;
    sync();
  }
  function focus() {
    focused = true;
    sync();
  }
  function blur() {
    focused = false;
    sync();
  }
  function hide() {
    hidden = true;
    sync();
  }
  function show() {
    hidden = false;
    focused = document.hasFocus();
    sync();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    if (active === dispose) active = undefined;
    cancelIntro();
    clearTimeout(timer);
    render = undefined;
    for (const event of gestures) document.removeEventListener(event, gesture, { capture: true });
    document.removeEventListener("visibilitychange", sync);
    window.removeEventListener("blur", blur);
    window.removeEventListener("focus", focus);
    window.removeEventListener("pagehide", hide);
    window.removeEventListener("pageshow", show);
    if (context && source && theme) {
      position = (position + Math.max(0, context.currentTime - startedAt)) % theme.duration;
      source.disconnect();
      source.stop();
    }
    gain?.disconnect();
    if (context) void context.close().catch(() => {});
  }
  active = dispose;
  for (const event of gestures) document.addEventListener(event, gesture, { capture: true });
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("blur", blur);
  window.addEventListener("focus", focus);
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", show);
  let mounting = true;
  const begin = () => {
    timer = undefined;
    ready = true;
    sync();
  };
  const cancelIntro = afterStudioIntro(() => {
    // The studio closes its audio over 200 ms and clears its dialog at 250 ms.
    if (mounting) ready = true;
    else timer = setTimeout(begin, 250);
  });
  mounting = false;
  if (ready) sync();
  return {
    setVolume(next: number) {
      level = volume(next);
      sync();
    },
    dispose,
  };
}
