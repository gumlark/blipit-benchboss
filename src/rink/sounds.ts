/** Rink noise made in the browser. There are no booth recordings yet. */

/** At volume 1 the loud cues peak here. The old beeps sat near a hundredth. */
const LOUD = 0.2;
const SILENT = 0.0001;

/** Fixed white noise from a xorshift, so every rink gets the same buffer. */
const noiseOf = (ctx: AudioContext): AudioBuffer => {
  const length = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let x = 0x6d2b79f5;
  for (let i = 0; i < length; i++) {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    data[i] = (x / 4294967296) * 2 - 1;
  }
  return buffer;
};

const hold = (
  amp: GainNode,
  when: number,
  peak: number,
  attack: number,
  until: number,
  dur: number,
) => {
  const top = Math.max(peak, SILENT);
  const rise = Math.max(attack, 0.001);
  const rest = Math.max(until, rise);
  const end = Math.max(dur, rest + 0.001);
  amp.gain.setValueAtTime(SILENT, when);
  amp.gain.exponentialRampToValueAtTime(top, when + rise);
  amp.gain.setValueAtTime(top, when + rest);
  amp.gain.exponentialRampToValueAtTime(SILENT, when + end);
};

const decay = (amp: GainNode, when: number, peak: number, dur: number) => {
  const top = Math.max(peak, SILENT);
  amp.gain.setValueAtTime(top, when);
  amp.gain.exponentialRampToValueAtTime(SILENT, when + Math.max(dur, 0.001));
};

const voice = (
  ctx: AudioContext,
  type: OscillatorType,
  freq: number,
  when: number,
  dur: number,
  into: AudioNode,
  amount: number,
  endFreq?: number,
) => {
  const node = ctx.createOscillator();
  node.type = type;
  node.frequency.setValueAtTime(freq, when);
  if (endFreq) node.frequency.exponentialRampToValueAtTime(endFreq, when + dur);
  const gain = ctx.createGain();
  gain.gain.value = amount;
  node.connect(gain);
  gain.connect(into);
  node.start(when);
  node.stop(when + dur);
};

const burst = (
  ctx: AudioContext,
  buffer: AudioBuffer,
  when: number,
  dur: number,
  peak: number,
  filter: BiquadFilterNode,
) => {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const amp = ctx.createGain();
  decay(amp, when, peak, dur);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start(when);
  src.stop(when + dur);
};

/** Low G major, three notes, held like an arena organ. */
const organ = (ctx: AudioContext, when: number, peak: number) => {
  const dur = 1.6;
  const amp = ctx.createGain();
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 980;
  low.Q.value = 0.5;
  amp.connect(low);
  low.connect(ctx.destination);
  hold(amp, when, peak, 0.09, 0.8, dur);

  const root = 98;
  const notes = [root, root * 1.25, root * 1.5];
  for (const freq of notes) {
    const partials: Array<[number, number]> = [
      [freq, 0.4],
      [freq * 1.006, 0.22],
      [freq * 2, 0.28],
      [freq * 3, 0.1],
    ];
    for (const [hz, amount] of partials) {
      voice(ctx, "sine", hz, when, dur, amp, amount / notes.length);
    }
  }
};

const crowd = (ctx: AudioContext, when: number, peak: number, noise: AudioBuffer) => {
  const dur = 0.45;
  const amp = ctx.createGain();
  amp.connect(ctx.destination);
  amp.gain.setValueAtTime(SILENT, when);
  amp.gain.exponentialRampToValueAtTime(Math.max(peak, SILENT), when + 0.03);
  amp.gain.exponentialRampToValueAtTime(SILENT, when + dur);

  const layers: Array<[BiquadFilterType, number, number, number]> = [
    ["lowpass", 360, 0.7, 0.62],
    ["bandpass", 1300, 0.6, 0.38],
  ];
  for (const [type, freq, q, amount] of layers) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = amount;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(amp);
    src.start(when);
    src.stop(when + dur);
  }
};

/** Two sawtooths a fifth apart, plus a short roar. */
const horn = (ctx: AudioContext, when: number, peak: number, noise: AudioBuffer) => {
  const dur = 1.3;
  const amp = ctx.createGain();
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.setValueAtTime(800, when);
  low.frequency.exponentialRampToValueAtTime(2100, when + 0.06);
  low.Q.value = 0.6;
  amp.connect(low);
  low.connect(ctx.destination);
  hold(amp, when, peak, 0.03, 1.02, dur);

  const root = 220;
  voice(ctx, "sawtooth", root, when, dur, amp, 0.62);
  voice(ctx, "sawtooth", root * 1.5, when, dur, amp, 0.38);
  crowd(ctx, when, peak * 0.5, noise);
};

/** High sine: chirp up, then a hard cut. Stays under 0.35s. */
const whistle = (ctx: AudioContext, when: number, peak: number) => {
  const dur = 0.3;
  const amp = ctx.createGain();
  const top = Math.max(peak, SILENT);
  amp.connect(ctx.destination);
  amp.gain.setValueAtTime(SILENT, when);
  amp.gain.exponentialRampToValueAtTime(top, when + 0.01);
  amp.gain.setValueAtTime(top, when + 0.24);
  amp.gain.linearRampToValueAtTime(0, when + dur);

  const node = ctx.createOscillator();
  node.type = "sine";
  node.frequency.setValueAtTime(2200, when);
  node.frequency.exponentialRampToValueAtTime(3700, when + 0.2);
  node.connect(amp);
  node.start(when);
  node.stop(when + dur);
};

/** Lowpassed noise thud plus a short body knock. Not a tone. */
const thud = (ctx: AudioContext, when: number, peak: number, noise: AudioBuffer) => {
  const dur = 0.24;
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.setValueAtTime(200, when);
  low.frequency.exponentialRampToValueAtTime(55, when + dur);
  low.Q.value = 0.8;
  burst(ctx, noise, when, dur, peak, low);

  const smack = ctx.createBiquadFilter();
  smack.type = "lowpass";
  smack.frequency.value = 640;
  burst(ctx, noise, when, 0.045, peak * 0.7, smack);

  const amp = ctx.createGain();
  amp.connect(ctx.destination);
  decay(amp, when, peak * 0.55, 0.08);
  const body = ctx.createOscillator();
  body.type = "sine";
  body.frequency.setValueAtTime(170, when);
  body.frequency.exponentialRampToValueAtTime(40, when + 0.08);
  body.connect(amp);
  body.start(when);
  body.stop(when + 0.08);
};

const buzz = (ctx: AudioContext, when: number, peak: number) => {
  const dur = 0.22;
  const amp = ctx.createGain();
  const grind = ctx.createBiquadFilter();
  grind.type = "lowpass";
  grind.frequency.setValueAtTime(1500, when);
  grind.frequency.exponentialRampToValueAtTime(380, when + dur);
  grind.Q.value = 1.4;
  amp.connect(grind);
  grind.connect(ctx.destination);
  hold(amp, when, peak, 0.008, 0.05, dur);
  voice(ctx, "sawtooth", 210, when, dur, amp, 0.55, 90);
  voice(ctx, "square", 263, when, dur, amp, 0.45);
};

const fight = (ctx: AudioContext, when: number, peak: number, noise: AudioBuffer) => {
  thud(ctx, when, peak, noise);
  thud(ctx, when + 0.12, peak * 0.9, noise);
  buzz(ctx, when + 0.2, peak * 0.85);
};

/** Stick snap. Both layers finish before 0.09s. */
const crack = (ctx: AudioContext, when: number, peak: number, noise: AudioBuffer) => {
  const high = ctx.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 1500;
  burst(ctx, noise, when, 0.05, peak, high);

  const wood = ctx.createBiquadFilter();
  wood.type = "bandpass";
  wood.frequency.value = 2800;
  wood.Q.value = 0.8;
  burst(ctx, noise, when, 0.035, peak * 0.65, wood);
};

/** Quiet blade. Short so a stream of log lines is not a machine gun. */
const scrape = (ctx: AudioContext, when: number, peak: number, noise: AudioBuffer) => {
  const dur = 0.09;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 7;
  band.frequency.setValueAtTime(3000, when);
  band.frequency.exponentialRampToValueAtTime(700, when + dur);
  burst(ctx, noise, when, dur, peak, band);
};

let opened: AudioContext | null = null;

/** Call this from the tap that starts a game, so a phone will allow the sound. */
export const openRink = (): void => {
  const Ctx = window.AudioContext;
  opened = opened ?? new Ctx();
  void opened.resume().catch(() => undefined);
};

export class RinkSound {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  private bed: GainNode | null = null;
  private volume = 0.7;

  /** Opens the context from a click, before any cue has played. */
  unlock(): void {
    this.context();
    this.hum();
  }

  cue(kind: string, volume = 0.7): void {
    this.volume = volume;
    if (volume <= 0) {
      if (this.bed) this.bed.gain.value = SILENT;
      return;
    }
    const ctx = this.context();
    this.hum();
    const when = ctx.currentTime;
    const peak = LOUD * volume;
    if (this.bed) {
      const lift = kind === "goal" ? 0.16 : kind === "hit" || kind === "shot-on-goal" ? 0.09 : 0.05;
      this.bed.gain.setTargetAtTime(lift * volume, when, 0.15);
      this.bed.gain.setTargetAtTime(0.045 * volume, when + 1.4, 0.8);
    }
    if (kind === "team-intro") {
      organ(ctx, when, peak);
      return;
    }
    if (kind === "goal") {
      horn(ctx, when, peak, this.buffer());
      return;
    }
    if (kind === "fight") {
      fight(ctx, when, peak, this.buffer());
      return;
    }
    if (
      kind === "faceoff" ||
      kind === "period-start" ||
      kind === "penalty" ||
      kind === "goalie-pull"
    ) {
      whistle(ctx, when, peak);
      return;
    }
    if (kind === "hit" || kind === "injury") {
      thud(ctx, when, peak, this.buffer());
      return;
    }
    if (kind === "shot-on-goal" || kind === "missed-shot" || kind === "blocked-shot") {
      crack(ctx, when, peak, this.buffer());
      return;
    }
    scrape(ctx, when, peak * 0.3, this.buffer());
  }

  stop(): void {
    void this.ctx?.suspend().catch(() => {});
  }

  private hum(): void {
    if (this.bed) return;
    const ctx = this.context();
    const noise = this.buffer();
    const master = ctx.createGain();
    master.gain.value = 0.045 * this.volume;
    master.connect(ctx.destination);
    const layers: Array<[BiquadFilterType, number, number]> = [
      ["lowpass", 420, 0.7],
      ["bandpass", 1500, 0.28],
    ];
    for (const [type, freq, amount] of layers) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      filter.Q.value = 0.6;
      const gain = ctx.createGain();
      gain.gain.value = amount;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
    }
    this.bed = master;
  }

  private context(): AudioContext {
    const Ctx = window.AudioContext;
    const ctx = this.ctx ?? opened ?? (this.ctx = new Ctx());
    this.ctx = ctx;
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    return ctx;
  }

  private buffer(): AudioBuffer {
    return (this.noise ??= noiseOf(this.context()));
  }
}
