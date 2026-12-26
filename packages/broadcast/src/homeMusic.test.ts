import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getEventListeners } from "node:events";

class Player {
  currentTime = 0;
  state = "running";
  destination = {};
  param = {
    value: 0,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
  gain = { gain: this.param, connect: vi.fn(), disconnect: vi.fn() };
  source = {
    loop: false,
    start: vi.fn(),
    stop: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    buffer: null as AudioBuffer | null,
  };
  createGain = () => this.gain;
  createBufferSource = () => this.source;
  createBuffer = vi.fn((channels: number, length: number, sampleRate: number) => {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return {
      duration: length / sampleRate,
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: (channel: number) => data[channel],
    };
  });
  suspend = vi.fn(async () => {
    this.state = "suspended";
  });
  resume = vi.fn(async () => {
    this.state = "running";
  });
  close = vi.fn(async () => {
    this.state = "closed";
  });
}

function environment(activated = true) {
  const devices: Player[] = [];
  const tab = Object.assign(new EventTarget(), {
    AudioContext: class extends Player {
      constructor() {
        super();
        devices.push(this);
      }
    },
  });
  const page = Object.assign(new EventTarget(), { hidden: false, hasFocus: vi.fn(() => true) });
  const activation = { hasBeenActive: activated };
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", tab);
  vi.stubGlobal("navigator", { userActivation: activation });
  return { devices, page, tab, activation };
}
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("arranges continuous stereo music with a quieter bridge, headroom, and overlapping loop tails", async () => {
  const { arrangeMusic } = await import("./homeMusic");
  const stages = arrangeMusic(new Player() as unknown as BaseAudioContext);
  let stage = stages.next(),
    yields = 0;
  while (!stage.done) {
    yields++;
    stage = stages.next();
  }
  expect(yields).toBeGreaterThanOrEqual(16);
  const music = stage.value;
  expect(music.duration).toBe(64);
  const l = music.getChannelData(0),
    r = music.getChannelData(1);
  let peak = 0,
    difference = 0;
  const power = new Float64Array(64);
  for (let i = 0; i < l.length; i++) {
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    power[Math.floor(i / music.sampleRate)] += l[i] ** 2 + r[i] ** 2;
    difference += Math.abs(l[i] - r[i]);
  }
  expect(peak).toBeLessThan(0.9);
  expect(Math.min(...power)).toBeGreaterThan(10);
  expect(difference / l.length).toBeGreaterThan(0.01);
  expect(power[40]).toBeLessThan(power[48]);
  for (const channel of [l, r])
    expect(Math.abs(channel[0] - channel[channel.length - 1])).toBeLessThan(0.01);
});

it("keeps a gesture during the logo but waits for the studio's fade", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const { setIntroPlaying } = await import("@blipit/sports-core/studio");
  const { devices, page, activation } = environment(false);
  setIntroPlaying(true);
  const music = playHomeMusic(0.48);
  activation.hasBeenActive = true;
  page.dispatchEvent(new Event("touchend"));
  vi.runAllTimers();
  expect(devices).toHaveLength(0);
  setIntroPlaying(false);
  vi.advanceTimersByTime(249);
  expect(devices).toHaveLength(0);
  vi.runAllTimers();
  const [player] = devices;
  expect(player.source.loop).toBe(true);
  expect(player.param.setTargetAtTime).toHaveBeenCalledWith(0.48, 0, expect.any(Number));
  expect(player.source.start).toHaveBeenCalledOnce();
  music.dispose();
});

it("requires user activation and respects mute, focus and page lifecycle without duplicating loops", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const { devices, page, tab, activation } = environment(false);
  const music = playHomeMusic(0.5);
  page.dispatchEvent(new Event("click"));
  vi.runAllTimers();
  expect(devices).toHaveLength(0);
  music.setVolume(0);
  activation.hasBeenActive = true;
  page.dispatchEvent(new Event("keydown"));
  expect(devices).toHaveLength(0);
  music.setVolume(2);
  vi.runAllTimers();
  const [player] = devices;
  expect(player.param.setTargetAtTime).toHaveBeenCalledWith(1, 0, expect.any(Number));
  music.setVolume(NaN);
  expect(player.param.setValueAtTime).toHaveBeenCalledWith(0, 0);
  expect(player.state).toBe("suspended");
  music.setVolume(0.3);
  expect(player.state).toBe("running");
  expect(player.param.setTargetAtTime).toHaveBeenLastCalledWith(0.3, 0, expect.any(Number));
  tab.dispatchEvent(new Event("blur"));
  page.hidden = true;
  tab.dispatchEvent(new Event("focus"));
  expect(player.state).toBe("suspended");
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(player.state).toBe("running");
  tab.dispatchEvent(new Event("pagehide"));
  music.setVolume(0.63);
  expect(player.state).toBe("suspended");
  tab.dispatchEvent(new Event("pageshow"));
  expect(player.state).toBe("running");
  page.dispatchEvent(new Event("pointerdown"));
  expect(player.param.setTargetAtTime).toHaveBeenLastCalledWith(0.63, 0, expect.any(Number));
  expect(player.source.start).toHaveBeenCalledOnce();
  music.dispose();
  expect(player.source.stop).toHaveBeenCalledOnce();
  expect(player.state).toBe("closed");
  expect(getEventListeners(page, "click")).toHaveLength(0);
  expect(getEventListeners(tab, "focus")).toHaveLength(0);
});

it("resumes from the saved position and reuses the score on home remount", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const { devices } = environment();
  const first = playHomeMusic(0.5);
  vi.runAllTimers();
  devices[0].currentTime = 67.25;
  const next = playHomeMusic(0.4);
  first.dispose();
  first.setVolume(0.8);
  vi.runAllTimers();
  expect(devices).toHaveLength(2);
  expect(devices[0].source.stop).toHaveBeenCalledOnce();
  expect(devices[0].close).toHaveBeenCalledOnce();
  expect(devices[1].createBuffer).not.toHaveBeenCalled();
  expect(devices[1].source.buffer).toBe(devices[0].source.buffer);
  expect(devices[1].source.start).toHaveBeenCalledWith(0, 3.25);
  next.dispose();
});

it("cancels queued starts and unfinished synthesis when leaving home", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const { setIntroPlaying } = await import("@blipit/sports-core/studio");
  const { devices, tab, page } = environment();
  setIntroPlaying(true);
  playHomeMusic(0.5).dispose();
  setIntroPlaying(false);
  vi.runAllTimers();
  expect(devices).toHaveLength(0);
  const music = playHomeMusic(0.5);
  vi.advanceTimersByTime(0);
  expect(devices[0].createBuffer).toHaveBeenCalledOnce();
  tab.dispatchEvent(new Event("blur"));
  vi.runAllTimers();
  tab.dispatchEvent(new Event("focus"));
  music.dispose();
  page.dispatchEvent(new Event("click"));
  vi.runAllTimers();
  expect(devices[0].source.start).not.toHaveBeenCalled();
  expect(devices[0].close).toHaveBeenCalledOnce();
});

it("keeps the menu usable without a DOM or with a disabled audio device", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  playHomeMusic(1).dispose();
  const { tab, page } = environment();
  Object.assign(tab, { AudioContext: undefined });
  playHomeMusic(0.6).dispose();
  Object.assign(tab, {
    AudioContext: class {
      constructor() {
        throw Error("audio unavailable");
      }
    },
  });
  playHomeMusic(0.8).dispose();
  expect(getEventListeners(page, "click")).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("retries an interrupted context on a fresh gesture, even if the initial resume was rejected", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const { devices, tab, page } = environment();
  Object.assign(tab, {
    AudioContext: class extends Player {
      constructor() {
        super();
        this.state = "suspended";
        this.resume.mockRejectedValueOnce(new Error("requires user gesture"));
        devices.push(this);
      }
    },
  });
  const music = playHomeMusic(0.5);
  await vi.runAllTimersAsync();
  expect(devices[0].state).toBe("suspended");
  page.dispatchEvent(new Event("click"));
  expect(devices[0].state).toBe("running");
  expect(devices[0].source.start).toHaveBeenCalledOnce();
  music.dispose();
});

it("keeps the Legends tune on the right beats and preserves the lift back to the rink organ", async () => {
  const { score, theme } = await import("./homeScore");
  expect(theme.map(([, , pitch]) => pitch)).toEqual([
    72, 76, 79, 81, 79, 76, 74, 72, 76, 76, 79, 81, 79, 76, 74, 72, 67,
  ]);
  expect(theme.map(([beat]) => beat)).toEqual([
    0, 1, 2, 3, 4, 4.5, 5, 6, 8, 9, 9.5, 10, 11, 12, 13, 13.5, 14,
  ]);
  const notes = score();
  for (const at of [0, 16, 88, 104]) {
    for (const [beat, length, n] of theme) {
      expect(
        notes.some(
          (x) =>
            x.part === "organ" &&
            x.beat === at + beat &&
            x.pitch === n - 12 + (at === 104 ? 2 : 0) &&
            x.length === length,
        ),
      ).toBe(true);
    }
  }
  expect(notes.filter((x) => x.part === "organ" && x.beat >= 56 && x.beat < 88)).toHaveLength(0);
});

function recording(decodeAudioData: () => Promise<AudioBuffer>) {
  const env = environment();
  const fetchScore = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([1, 2])));
  vi.stubGlobal("fetch", fetchScore);
  Object.assign(env.tab, {
    AudioContext: class extends Player {
      decodeAudioData = decodeAudioData;
      constructor() {
        super();
        env.devices.push(this);
      }
    },
  });
  return { ...env, fetchScore };
}

it("unlocks one recording on demand, respecting mute or a hidden page during decoding", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const decoded = Promise.withResolvers<AudioBuffer>();
  const { devices, fetchScore, page, tab } = recording(() => decoded.promise);
  const music = playHomeMusic(0);
  await vi.advanceTimersByTimeAsync(1);
  expect(fetchScore).not.toHaveBeenCalled();
  music.setVolume(0.4);
  await vi.advanceTimersByTimeAsync(1);
  const [player] = devices;
  expect(fetchScore).toHaveBeenCalledOnce();
  music.setVolume(0);
  tab.dispatchEvent(new Event("pagehide"));
  const buffer = { duration: 64, numberOfChannels: 2 } as AudioBuffer;
  decoded.resolve(buffer);
  await vi.advanceTimersByTimeAsync(1);
  expect(player.source.start).not.toHaveBeenCalled();
  music.setVolume(0.75);
  await vi.advanceTimersByTimeAsync(1);
  expect(player.source.start).not.toHaveBeenCalled();
  tab.dispatchEvent(new Event("pageshow"));
  page.dispatchEvent(new Event("keydown"));
  await vi.runAllTimersAsync();
  expect(player.source.start).toHaveBeenCalledOnce();
  expect(player.source.buffer).toBe(buffer);
  expect(player.param.setTargetAtTime).toHaveBeenCalledWith(0.75, 0, expect.any(Number));
  expect(player.createBuffer).not.toHaveBeenCalled();
  music.dispose();
});

it("uses the local score if decoding stalls and ignores a late result", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const decoded = Promise.withResolvers<AudioBuffer>();
  const { devices, fetchScore } = recording(() => decoded.promise);
  const music = playHomeMusic(0.6);
  await vi.advanceTimersByTimeAsync(2499);
  const [player] = devices;
  expect(player.source.start).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  expect(fetchScore.mock.calls[0][1]?.signal?.aborted).toBe(true);
  const synth = player.source.buffer;
  expect(synth?.duration).toBe(64);
  decoded.resolve({ duration: 64, numberOfChannels: 2 } as AudioBuffer);
  await vi.runAllTimersAsync();
  expect(player.source.start).toHaveBeenCalledOnce();
  music.dispose();
  const resumed = playHomeMusic(0.4);
  await vi.runAllTimersAsync();
  expect(devices[1].source.buffer).toBe(synth);
  resumed.dispose();
});

it("aborts a pending download on disposal and rejects a truncated master", async () => {
  const { playHomeMusic } = await import("./homeMusic");
  const { devices, fetchScore } = recording(
    async () => ({ duration: 3, numberOfChannels: 2 }) as AudioBuffer,
  );
  const music = playHomeMusic(0.48);
  vi.advanceTimersByTime(0);
  music.dispose();
  expect(fetchScore.mock.calls[0][1]?.signal?.aborted).toBe(true);
  const next = playHomeMusic(0.3);
  await vi.runAllTimersAsync();
  expect(devices[0].source.start).not.toHaveBeenCalled();
  expect(devices[1].source.buffer?.duration).toBe(64);
  next.dispose();
});
