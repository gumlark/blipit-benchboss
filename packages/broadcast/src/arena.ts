import {
  addModes,
  addNoise,
  createBed,
  createMixer,
  createNoise,
  finish,
  indexFrom,
  silence,
  type Mixer,
} from "@blipit/sports-core/sound";
import { createRinkOrgan } from "./organ";
import type { Game, GameEvent, Kind } from "@blipit/engine";
import type { AudioSettings } from "./index";

const duration = {
  skate: 0.68,
  stick: 0.18,
  pad: 0.23,
  shot: 0.26,
  wall: 0.57,
  hit: 0.39,
  post: 0.87,
  whistle: 0.46,
  horn: 2.7,
  buzzer: 0.91,
  chime: 0.49,
};
type Sound = keyof typeof duration;
const effects: Partial<Record<Kind, Sound>> = {
  pass: "stick",
  faceoff: "stick",
  shot: "shot",
  tip: "stick",
  carry: "skate",
  change: "skate",
  dump: "shot",
  takeaway: "stick",
  save: "pad",
  block: "pad",
  hit: "hit",
  post: "post",
  boards: "wall",
  whistle: "whistle",
  intermission: "buzzer",
  final: "buzzer",
};
const samples = [
  "bed_low",
  "bed_high",
  "gasp_1",
  "gasp_2",
  "roar_1",
  "roar_2",
  "groan_1",
  "groan_2",
  "cheer_1",
  "cheer_2",
  "cheer_3",
];
const hz = 24000;

/** Original rink Foley. Resonances vary independently of the simulation seed. */
export function foley(sound: Sound, take: number) {
  const out = silence(duration[sound], hz),
    noise = createNoise(sound + take);
  const burst = (
    at: number,
    low: number,
    high: number,
    decay: number,
    gain: number,
    attack = 0.001,
  ) => addNoise(out, hz, noise, { at, low, high, attack, decay, gain });
  const ring = (at: number, pitch: number, decay: number, gain: number) =>
    addModes(out, hz, { at, modes: [{ hz: pitch, level: 1, decay }], gain });
  switch (sound) {
    case "stick":
    case "pad":
    case "shot":
    case "wall":
    case "hit": {
      const [pitch, decay, high] = {
        stick: [820, 0.06, 9300],
        shot: [495, 0.16, 9800],
        pad: [185, 0.09, 4100],
        wall: [115, 0.45, 5400],
        hit: [88, 0.33, 2500],
      }[sound];
      for (const n of [1, 1.58, 2.4, 4.1, 6.3])
        ring(0, pitch * n * (0.94 + 0.1 * noise()), decay / Math.sqrt(n), 0.45 / Math.sqrt(n));
      burst(0, 50, high, 0.12, 1);
      if (sound === "wall" || sound === "hit") burst(0.04, 80, 1400, 0.31, 0.43);
      if (sound === "shot") burst(0.017, 1500, 8000, 0.17, 0.29);
      return finish(out, hz, sound === "shot" || sound === "hit" ? 0.54 : 0.36);
    }
    case "skate":
      for (let i = 0; i < 15; i++)
        burst(
          0.012 * i + noise() * 0.02,
          1200 + noise() * 1000,
          4600 + noise() * 4600,
          0.23 + noise() * 0.16,
          0.13 + noise() * 0.25,
          0.026,
        );
      return finish(out, hz, 0.18);
    case "post":
      burst(0, 800, 7800, 0.047, 1);
      for (const n of [1140, 1640, 2880, 4340]) ring(0, n, 0.82, 0.6);
      return finish(out, hz, 0.31);
    case "chime":
      ring(0, 740, 0.35, 1);
      ring(0.11, 1110, 0.43, 0.82);
      return finish(out, hz, 0.22);
    case "whistle":
    case "horn":
    case "buzzer": {
      const blowing = sound === "whistle",
        length = duration[sound];
      for (const pitch of blowing
        ? [3010, 3080, 3250]
        : sound === "horn"
          ? [157, 197, 233]
          : [88, 175, 263]) {
        let angle = 0;
        for (let i = 0; i < out.length; i++) {
          const t = i / hz;
          const surface = blowing
            ? 0.68 + 0.26 * Math.sin(t * 301) + noise() * 0.16
            : 0.7 + 0.11 * Math.sin(t * 8);
          const envelope = Math.min(
            1,
            t / (blowing ? 0.017 : 0.08),
            (length - t) / (blowing ? 0.09 : 0.25),
          );
          angle += (Math.PI * 2 * (pitch + Math.sin(t * 19) * (blowing ? 35 : 0.87))) / hz;
          out[i] +=
            surface *
            envelope *
            (Math.sin(angle) + 0.32 * Math.sin(2 * angle) + 0.24 * Math.sin(3 * angle));
        }
      }
      return finish(out, hz, blowing ? 0.165 : 0.255);
    }
  }
}

function startBuffer(
  ctx: BaseAudioContext,
  buffer: AudioBuffer,
  output: AudioNode,
  level: number,
  pan = 0,
  rate = 1,
) {
  const source = ctx.createBufferSource(),
    gain = ctx.createGain(),
    position = ctx.createStereoPanner();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  position.pan.value = pan;
  gain.gain.value = level;
  source.connect(position).connect(gain).connect(output);
  source.start();
  return source;
}
function sample(ctx: BaseAudioContext, sound: Sound, take: number) {
  const wave = foley(sound, take);
  const buffer = ctx.createBuffer(1, wave.length, hz);
  buffer.getChannelData(0).set(wave);
  return buffer;
}

export function createArena(ctx: AudioContext) {
  const mixer: Mixer = createMixer(ctx, 1.5);
  const organ = createRinkOrgan(ctx, mixer.organInput);
  let speed = 1,
    radio = false,
    music = true;
  const buffers = new Map<string, AudioBuffer>();
  const audience = createBed(ctx, buffers, mixer.inputs.crowd);
  const lifespan = new AbortController();
  const running = new Set<AudioBufferSourceNode>();
  const previous = new Map<Sound, number>();
  const bell = sample(ctx, "chime", 0);
  let paused = false,
    started = false,
    lastCrowd = -10;
  function load() {
    if (started) return;
    started = true;
    for (const id of samples) {
      void fetch("/voices/" + id + ".mp3", { signal: lifespan.signal })
        .then((response) => {
          if (!response.ok) throw Error("Arena sample unavailable");
          return response.arrayBuffer();
        })
        .then((bytes) => ctx.decodeAudioData(bytes))
        .then((buffer) => {
          if (lifespan.signal.aborted) return;
          buffers.set(id, buffer);
          if (!paused) audience.setRunning(true);
        })
        .catch(() => {
          /* Other channels are independent, including fully synthesized rink effects. */
        });
    }
  }
  function play(buffer: AudioBuffer | undefined, to: AudioNode, level: number, pan = 0, rate = 1) {
    if (!buffer) return;
    const source = startBuffer(ctx, buffer, to, level, pan, rate);
    running.add(source);
    source.onended = () => running.delete(source);
  }
  const effect = (sound: Sound, event: GameEvent) => {
    if ((previous.get(sound) ?? -10) + 0.13 > ctx.currentTime) return;
    previous.set(sound, ctx.currentTime);
    const take = indexFrom(String(event.tick), 3),
      id = sound + take;
    if (!buffers.has(id)) buffers.set(id, sample(ctx, sound, take));
    play(
      buffers.get(id),
      mixer.inputs.effects,
      1,
      event.x * 0.005,
      sound === "horn" ? 1 : 0.95 + take * 0.05,
    );
  };
  return {
    mixer,
    skip: organ.stop,
    configure(settings: AudioSettings) {
      const nextSpeed = settings.speed ?? 1;
      music = settings.music > 0 && !settings.fast;
      if (!music || speed !== nextSpeed || radio !== (settings.mode === "Radio")) organ.stop();
      speed = nextSpeed;
      radio = settings.mode === "Radio";
      mixer.setAmongCrowd(!!settings.amongCrowd);
      mixer.setVolume("booth", settings.mode === "Off" ? 0 : settings.voice);
      for (const channel of ["crowd", "effects", "music", "pa"] as const)
        mixer.setVolume(channel, settings[channel]);
      if (settings.crowd) load();
    },
    chime(volume: number) {
      // The alert must sound even while a decision pauses the live broadcast.
      if (volume > 0) startBuffer(ctx, bell, ctx.destination, volume);
    },
    pause(value: boolean) {
      paused = value;
      mixer.setMasterOpen(!paused, 0.06);
      if (paused) {
        organ.stop();
        audience.calm();
        running.forEach((source) => source.stop());
      }
      audience.setRunning(!paused);
    },
    play(event: GameEvent, fast: boolean, game: Game) {
      const { kind, side, score, tick } = event;
      if (paused || ctx.state !== "running") return;
      if (
        fast &&
        !(["goal", "penalty", "intermission", "final", "shootout"] as string[]).includes(kind)
      )
        return;
      if (effects[kind]) effect(effects[kind], event);
      const big = kind === "goal" || (kind === "shootout" && event.text.includes("scores!"));
      if (big && side === 1) effect("horn", event);
      if (!fast && music) organ.play(event, game, speed, radio);
      const close = event.period >= 3 && Math.abs(score[0] - score[1]) < 2;
      audience.setExcitement(close ? 0.52 : 0.25);
      const sound = big
        ? side === 1
          ? "roar"
          : "groan"
        : kind === "post"
          ? "gasp"
          : kind === "hit" || (kind === "save" && side === 1)
            ? "cheer"
            : undefined;
      if (sound && (big || ctx.currentTime - lastCrowd > 3.3)) {
        lastCrowd = ctx.currentTime;
        audience.lift(big ? 1 : 0.42);
        play(
          buffers.get(sound + "_" + (1 + indexFrom("fan" + tick, sound === "cheer" ? 3 : 2))),
          mixer.inputs.crowd,
          big ? 1 : 0.48,
        );
      }
      if (kind === "final") audience.setRunning(false);
    },
    dispose() {
      organ.stop();
      lifespan.abort();
      audience.setRunning(false);
      running.forEach((node) => node.stop());
      mixer.dispose();
      buffers.clear();
    },
  };
}
