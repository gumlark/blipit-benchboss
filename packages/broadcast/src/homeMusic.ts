// SPDX-License-Identifier: GPL-3.0-only
import { afterStudioIntro } from "@blipit/sports-core/studio";
import { arrangeMusic, seconds } from "./homeScore";

export { arrangeMusic };

async function recordedScore(context: AudioContext, signal: AbortSignal) {
  const response = await fetch(new URL("./homeScore.mp3", import.meta.url), { signal });
  if (!response.ok) throw Error("Hockey theme unavailable");
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  if (Math.abs(buffer.duration - seconds) > 0.1 || buffer.numberOfChannels !== 2)
    throw Error("Incomplete hockey theme");
  return buffer;
}

const gestures = ["click", "pointerdown", "touchend", "keydown"] as const;
let active: (() => void) | undefined,
  theme: AudioBuffer | undefined,
  position = 0;
const volume = (level: number) => (Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0);

/** Mount one instance across the menus. A replacement takes ownership immediately,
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
  let request: AbortController | undefined;
  function load(ctx: AudioContext) {
    const controller = new AbortController();
    request = controller;
    // A slow decoder must not hold up the fallback. Discard a late result
    // even if the request already reached the decoding stage when aborted.
    const finish = (recording?: AudioBuffer) => {
      if (disposed || request !== controller) return;
      clearTimeout(timer);
      request = undefined;
      if (recording) theme = recording;
      else render = arrangeMusic(ctx);
      fill();
    };
    timer = setTimeout(() => {
      controller.abort();
      finish();
    }, 2500);
    void recordedScore(ctx, controller.signal).then(finish, () => finish());
  }
  function fill() {
    timer = undefined;
    if (!audible() || !context || !gain || source) return;
    try {
      if (!theme) {
        if (
          !render &&
          typeof context.decodeAudioData === "function" &&
          typeof AbortController !== "undefined"
        ) {
          load(context);
          return;
        }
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
    request?.abort();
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
