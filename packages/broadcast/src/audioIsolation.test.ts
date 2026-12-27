import { afterEach, expect, it, vi } from "vitest";
import { start } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { createBooth, defaultAudio } from "./index";

// Trace the real mixer connections, including the parallel dry and hall paths.
// Measure settled gain only. Filters, timing and limiter processing belong to
// the browser. Connections to control parameters carry no audio to the output.
class Parameter {
  value = 1;
  setValueAtTime(value: number) {
    this.value = value;
  }
  setTargetAtTime = this.setValueAtTime;
  linearRampToValueAtTime = this.setValueAtTime;
  cancelScheduledValues() {}
}

class Port {
  outputs: Port[] = [];
  connect(target: Port | Parameter) {
    if (target instanceof Port) this.outputs.push(target);
    return target;
  }
  disconnect() {
    this.outputs = [];
  }
  level(): number {
    return this.outputs.reduce((sum, next) => sum + next.level(), 0);
  }
}

class Fader extends Port {
  gain = new Parameter();
  override level() {
    return this.gain.value * super.level();
  }
}

class Meter {
  state = "running";
  sampleRate = 24000;
  currentTime = 0;
  destination = Object.assign(new Port(), { level: () => 1 });
  sources: Port[] = [];
  createGain = () => new Fader();
  createWaveShaper = () => new Port();
  createConvolver = () => new Port();
  createStereoPanner = () => Object.assign(new Port(), { pan: {} });
  createDelay = () => Object.assign(new Port(), { delayTime: {} });
  createBiquadFilter = () => Object.assign(new Port(), { frequency: {}, Q: {}, gain: {} });
  createDynamicsCompressor = () =>
    Object.assign(new Port(), { threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} });
  close = async () => {};

  createBuffer(count: number, length: number) {
    const channels = Array.from({ length: count }, () => new Float32Array(length));
    return { getChannelData: (i: number) => channels[i] };
  }

  createBufferSource() {
    const source = new Port(),
      sources = this.sources;
    return Object.assign(source, {
      playbackRate: {},
      buffer: null as AudioBuffer | null,
      start() {
        if (this.buffer?.getChannelData(0).some((sample) => sample !== 0)) sources.push(source);
      },
      stop() {
        source.disconnect();
      },
    });
  }

  // Re-read the same sources after the user moves either slider.
  listen(trigger: () => void) {
    const first = this.sources.length;
    trigger();
    const started = this.sources.slice(first);
    return () => started.reduce((sum, source) => sum + source.level(), 0);
  }
}

afterEach(() => vi.unstubAllGlobals());

function match() {
  const meter = new Meter();
  vi.stubGlobal(
    "AudioContext",
    vi.fn(function () {
      return meter;
    }),
  );
  const [away, home] = makeLeague();
  const game = start(away, home, "sound-check");
  const booth = createBooth(() => {});
  const levels = (music: number, chime: number) =>
    booth.configure({
      ...defaultAudio,
      music,
      chime,
      crowd: 0,
      effects: 0,
      pa: 0,
      voice: 0,
      pack: false,
    });
  const organ = () => meter.listen(() => booth.play(game.events[0], game));
  const alert = () => meter.listen(booth.chime)();
  return { levels, organ, alert, booth };
}

it("mutes the organ and decision alerts independently in all four combinations", () => {
  const { levels, organ, alert, booth } = match();
  levels(0.8, 0.6);
  booth.unlock();
  const opening = organ();
  const reference = opening();
  expect(reference).toBeGreaterThan(0);
  expect(alert()).toBeCloseTo(0.6);
  for (const music of [0, 0.8]) {
    for (const chime of [0, 0.6]) {
      levels(music, chime);
      const phrase = organ();
      expect(phrase()).toBe(music ? reference : 0);
      expect(alert()).toBe(chime);
    }
  }
  booth.dispose();
});

it("updates a playing organ phrase and leaves the chime audible during a coaching pause", () => {
  const { levels, organ, alert, booth } = match();
  levels(0.8, 0.6);
  booth.unlock();
  const phrase = organ();
  const original = phrase();
  expect(original).toBeGreaterThan(0);
  levels(0.8, 0.3);
  expect(phrase()).toBe(original);
  expect(alert()).toBeCloseTo(0.3);
  levels(0.4, 0.3);
  expect(phrase()).toBeCloseTo(original / 2);
  expect(alert()).toBeCloseTo(0.3);
  booth.pause(true);
  expect(phrase()).toBe(0);
  expect(alert()).toBeCloseTo(0.3);
  levels(0.4, 0);
  expect(alert()).toBe(0);
  booth.dispose();
});
