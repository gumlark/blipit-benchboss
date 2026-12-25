/** Plays recorded booth clips in order. A missing file is skipped. */

export class Booth {
  private ctx: AudioContext | null = null;
  private cache = new Map<string, AudioBuffer | null>();
  private token = 0;

  constructor(private readonly base: string) {}

  stop() {
    this.token += 1;
  }

  async play(ids: string[]) {
    const token = ++this.token;
    const AudioCtx = window.AudioContext;
    const ctx = this.ctx ?? (this.ctx = new AudioCtx());
    if (ctx.state !== "running") await ctx.resume();
    for (const id of ids) {
      if (token !== this.token) return;
      const buffer = await this.load(ctx, id);
      if (!buffer || token !== this.token) continue;
      await new Promise<void>((resolve) => {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => resolve();
        source.start();
      });
    }
  }

  private async load(ctx: AudioContext, id: string) {
    if (this.cache.has(id)) return this.cache.get(id) ?? null;
    try {
      const response = await fetch(`${this.base}voices/${id}.mp3`);
      if (!response.ok) throw new Error(String(response.status));
      const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      this.cache.set(id, buffer);
      return buffer;
    } catch {
      this.cache.set(id, null);
      return null;
    }
  }
}
