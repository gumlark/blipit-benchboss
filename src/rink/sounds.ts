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

  cue(kind: string, volume = 0.7) {
    if (volume <= 0) return;
    const ctx = this.context();
    const gain = 0.12 * volume;
    if (kind === "team-intro") {
      tone(ctx, 196, 1.4, "sine", gain * 0.7);
      tone(ctx, 294, 1.4, "triangle", gain * 0.35);
      return;
    }
    if (kind === "goal") {
      tone(ctx, 220, 1.1, "sawtooth", gain);
      tone(ctx, 330, 1.1, "square", gain * 0.5);
      return;
    }
    if (kind === "fight") {
      tone(ctx, 70, 0.35, "sawtooth", gain);
      tone(ctx, 1900, 0.2, "sine", gain * 0.4);
      return;
    }
    if (kind === "faceoff" || kind === "period-start" || kind === "penalty" || kind === "goalie-pull") {
      tone(ctx, 1800, 0.18, "sine", gain * 0.6);
      tone(ctx, 2200, 0.12, "sine", gain * 0.35);
      return;
    }
    if (kind === "hit" || kind === "injury") {
      tone(ctx, 90, 0.2, "triangle", gain);
      return;
    }
    if (kind === "shot-on-goal" || kind === "missed-shot" || kind === "blocked-shot") {
      tone(ctx, 540, 0.08, "square", gain * 0.6);
      return;
    }
    tone(ctx, 180, 0.05, "triangle", gain * 0.25);
  }

  stop() {
    void this.ctx?.suspend();
  }
}
