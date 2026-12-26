export type Announcer = "play_by_play" | "color" | "pa";
export type Energy = "calm" | "engaged" | "excited" | "electric";
export interface BoothLine {
  speaker: Announcer;
  text: string;
  energy: Energy;
}
export type Cue = {
  speaker: Announcer;
  parts: readonly string[];
  priority: number;
  fallback?: readonly string[];
  /** Let this fragment finish before replacing an earlier line with the outcome. */
  continueAfter?: string;
  energy?: Energy;
};
// Legends booth/writer/words.ts
export const estimateSeconds = (text: string): number =>
  0.25 + text.length / 15.5 + (text.match(/[.!?…]\s/g)?.length ?? 0) * 0.3;
