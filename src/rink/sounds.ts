/** Rink noise made in the browser. There are no booth recordings yet. */

const tone = (ctx: AudioContext, freq: number, dur: number, type: OscillatorType, gain: number) => {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ctx.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
};

export class RinkSound {
  private ctx: AudioContext | null = null;

  private context() {
    const Ctx = window.AudioContext;
    const ctx = this.ctx ?? (this.ctx = new Ctx());
    if (ctx.state !== "running") void ctx.resume();
    return ctx;
  }

  cue(kind: string) {
    const ctx = this.context();
    if (kind === "goal") {
      tone(ctx, 220, 1.1, "sawtooth", 0.08);
      tone(ctx, 330, 1.1, "square", 0.04);
      return;
    }
    if (kind === "faceoff" || kind === "period-start" || kind === "penalty") {
      tone(ctx, 1800, 0.18, "sine", 0.05);
      tone(ctx, 2200, 0.12, "sine", 0.03);
      return;
    }
    if (kind === "hit") {
      tone(ctx, 90, 0.2, "triangle", 0.09);
      return;
    }
    if (kind === "shot-on-goal" || kind === "missed-shot" || kind === "blocked-shot") {
      tone(ctx, 540, 0.08, "square", 0.05);
      return;
    }
    tone(ctx, 180, 0.05, "triangle", 0.02);
  }

  stop() {
    void this.ctx?.suspend();
  }
}
