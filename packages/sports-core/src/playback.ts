/** The live clock never reads from this buffer. Values must be immutable snapshots. */
export class Tape<T> {
  frames: T[] = [];
  highlights: T[][] = [];
  private remaining = 0;
  constructor(
    readonly length = 45,
    readonly postRoll = 0,
  ) {}
  capture(frame: T, highlight = false) {
    this.frames.push(frame);
    if (this.frames.length > this.length) this.frames.shift();
    if (!highlight && this.remaining > 0) {
      this.highlights.at(-1)?.push(frame);
      this.remaining--;
    }
    if (highlight) {
      this.remaining = this.postRoll;
      this.highlights.push(this.frames.slice());
      if (this.highlights.length > 18) this.highlights.shift();
    }
  }
}
export function clock(seconds: number) {
  const t = Math.max(0, Math.ceil(seconds));
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
}
export const keyAction = (e: KeyboardEvent) => {
  if (
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.repeat ||
    (e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable]")
  )
    return "";
  return e.key.toLowerCase();
};

export { useIdleControls } from "./useIdleControls";
export { useOutOfSight } from "./useOutOfSight";
