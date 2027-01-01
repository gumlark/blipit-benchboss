import { createDeviceEngine, hasDeviceVoice, localVoices } from "./device";
import { createLibrary, inTime } from "./library";
import { createClipPlayer } from "@gumlark/blipit-voices";
import { createPausableTimers } from "./pausable";
import { type BoothLine, type Cue, estimateSeconds } from "./types";

type Output = { booth: AudioNode; pa: AudioNode };
type VoiceSettings = { voice: number; pa: number; pack: boolean };
type Caption = (line: BoothLine | null) => void;

/** Active speaker plus at most one essential follow-up. Routine calls never queue. */
export function createNarrator(url: string, onCaption: Caption) {
  const player = createClipPlayer(),
    timers = createPausableTimers();
  let device: ReturnType<typeof createDeviceEngine> | undefined;
  let library: ReturnType<typeof createLibrary> | undefined;
  let output: Output | undefined;
  let settings: VoiceSettings = { voice: 1, pa: 0, pack: true };
  type Turn = { priority: number; abort: AbortController; opening?: string; clip?: string };
  let current: Turn | undefined;
  let queued: Cue[] | undefined;
  let gone = false,
    paused = false;
  const stop = () => {
    queued = undefined;
    current?.abort.abort();
    current = undefined;
    onCaption(null);
  };
  const deliver = async (cue: Cue, turn: Turn) => {
    const { signal } = turn.abort;
    turn.opening = cue.parts[0];
    turn.clip = undefined;
    const isPa = cue.speaker === "pa";
    const volume = isPa ? settings.pa : settings.voice;
    if (isPa && volume === 0) return;
    const local = volume > 0 && hasDeviceVoice() && localVoices().length > 0;
    const target = isPa ? output?.pa : output?.booth;
    const record =
      volume > 0 && settings.pack && library && target?.context.state === "running"
        ? await inTime(library.load(cue, !local, signal), cue.priority >= 4 ? 1300 : 580, signal)
        : null;
    if (signal.aborted) return;
    const line = {
      speaker: cue.speaker,
      text: (record?.parts ?? cue.parts).join(" "),
      energy: cue.energy ?? "engaged",
    };
    const brief =
      cue.captionOpening && cue.captionOpening === record?.parts[0] && record.segments.length > 1;
    onCaption(brief ? { ...line, text: record.parts[0] } : line);
    if (record && target) {
      turn.clip = record.parts[0];
      for (const [index, clip] of record.segments.entries()) {
        if (signal.aborted) return;
        if (brief && index === 1) onCaption(line);
        await player.play(clip, target, signal);
        turn.opening = undefined;
        turn.clip = undefined;
        if (queued?.[0].continueAfter) break;
      }
    } else if (local) {
      device ??= createDeviceEngine();
      device.setVolume(volume);
      if (await device.speak(line, signal)) return;
      await timers.wait(estimateSeconds(line.text) * 1000, signal);
    } else {
      await timers.wait(estimateSeconds(line.text) * 1000, signal);
    }
  };
  function say(lines: Cue[]) {
    if (!lines.length || gone || paused) return false;
    const priority = lines[0].priority;
    if (current) {
      if (priority >= 5 && current.priority >= 5) {
        queued = lines;
        return true;
      }
      if (
        priority < 3 ||
        priority <= current.priority ||
        (queued && priority <= queued[0].priority)
      )
        return false;
      const splice = lines[0].afterClip;
      if (splice && current.clip === splice.fragment) {
        const [lead, ...rest] = lines;
        queued = [{ ...lead, parts: splice.parts, continueAfter: splice.fragment }, ...rest];
        return true;
      }
      if (lines[0].continueAfter && current.opening === lines[0].continueAfter) {
        queued = lines;
        return true;
      }
      queued = undefined;
      current.abort.abort();
    }
    const turn = { priority, abort: new AbortController() };
    current = turn;
    const { signal } = turn.abort;
    async function run() {
      for (const cue of lines) {
        if (signal.aborted || queued) break;
        turn.priority = cue.priority;
        await deliver(cue, turn);
      }
    }
    void run()
      .catch(() => {})
      .finally(() => {
        if (current !== turn) return;
        current = undefined;
        const next = queued;
        queued = undefined;
        if (next) say(next);
        else onCaption(null);
      });
    return true;
  }
  return {
    say,
    stop,
    connect(next: Output) {
      output = next;
      library ??= createLibrary(url, next.booth.context);
      if (settings.pack && settings.voice) library.warm();
    },
    configure(next: VoiceSettings) {
      if (
        (!next.voice && settings.voice) ||
        (!next.pa && settings.pa) ||
        next.pack !== settings.pack
      )
        stop();
      if (next.pack && (!settings.pack || (!settings.voice && next.voice))) library?.warm();
      settings = next;
    },
    pause(value: boolean) {
      paused = value;
      player.setPaused(value);
      device?.setPaused(value);
      timers.setPaused(value);
    },
    dispose() {
      gone = true;
      stop();
      timers.dispose();
      player.stop();
      library?.dispose();
      device?.dispose();
    },
  };
}
