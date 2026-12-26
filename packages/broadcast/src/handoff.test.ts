import { afterEach, expect, it, vi } from "vitest";
import { createNarrator, type Cue, type VoiceManifest } from "@blipit/sports-core/sound";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each(["playing", "loading", "uninterrupted"])(
  "hands off a shot while the name clip is %s",
  async (state) => {
    vi.useFakeTimers();
    // Each one-second clip starts with a distinct sample. Exercise the actual
    // fragment lookup, slicing and playback order without a browser audio device.
    const words = ["Toma.", "Shoots!", "Scores!"];
    const manifest: VoiceManifest = {
      version: 1,
      banks: ["0123456789abcdef.mp3"],
      clips: {
        play_by_play: { toma: [0, 0, 24000], shoots: [0, 24000, 24000], scores: [0, 48000, 24000] },
        color: {},
        pa: {},
      },
    };
    vi.stubGlobal("fetch", async (url: string) => ({
      ok: true,
      arrayBuffer: async () =>
        new TextEncoder().encode(url.endsWith(".json") ? JSON.stringify(manifest) : "").buffer,
    }));
    const samples = new Float32Array(72000);
    words.forEach((_, index) => (samples[24000 * index] = index + 1));
    const heard: string[] = [],
      captions: string[] = [];
    const output = {
      context: {
        state: "running",
        currentTime: 0,
        decodeAudioData: async () => ({
          sampleRate: 24000,
          length: samples.length,
          getChannelData: () => samples,
        }),
        createBuffer(_channels: number, length: number) {
          const data = new Float32Array(length);
          return { getChannelData: () => data };
        },
        createGain: () => ({ gain: {}, connect() {}, disconnect() {} }),
        createBufferSource: () => ({
          buffer: null as AudioBuffer | null,
          onended: () => {},
          connect() {},
          start() {
            heard.push(words[this.buffer!.getChannelData(0)[0] - 1]);
            setTimeout(this.onended, 1000);
          },
        }),
      },
    } as unknown as AudioNode;
    const narrator = createNarrator("/", (line) => {
      if (line) captions.push(line.text);
    });
    narrator.connect({ booth: output, pa: output });
    const shot: Cue = { speaker: "play_by_play", priority: 2, parts: ["Toma.", "Shoots!"] };
    narrator.say([{ ...shot, captionOpening: "Toma." }]);
    if (state === "uninterrupted") {
      await vi.advanceTimersByTimeAsync(2200);
      expect(heard).toEqual(["Toma.", "Shoots!"]);
      expect(captions).toEqual(["Toma.", "Toma. Shoots!"]);
      narrator.dispose();
      return;
    }
    const started = state === "playing";
    if (started) await vi.advanceTimersByTimeAsync(200);
    expect(heard).toEqual(started ? ["Toma."] : []);
    narrator.say([
      {
        ...shot,
        priority: 5,
        parts: ["Toma.", "Scores!"],
        afterClip: { fragment: "Toma.", parts: ["Scores!"] },
      },
    ]);
    await vi.advanceTimersByTimeAsync(started ? 799 : 999);
    expect(heard).toEqual(["Toma."]);
    expect(captions).toEqual([started ? "Toma." : "Toma. Scores!"]);
    await vi.advanceTimersByTimeAsync(1100);
    expect(heard).toEqual(["Toma.", "Scores!"]);
    expect(captions).toEqual(started ? ["Toma.", "Scores!"] : ["Toma. Scores!"]);
    narrator.dispose();
  },
);
