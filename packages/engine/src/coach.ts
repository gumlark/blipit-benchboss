import { rngFor } from "./random";
import type { Side } from "./types";

const PERIOD = 20 * 60;

export type NightPlan = {
  changes: { t: number; side: Side }[];
  fightAt: number | null;
  fightSide: Side;
  injuryAt: number | null;
  injurySide: Side;
};

/** What the coaches decide before the puck drops. The same seed is the same night. */
export const nightPlan = (seed: number): NightPlan => {
  const rng = rngFor(seed ^ 0x51ed);
  const changes: { t: number; side: Side }[] = [];
  for (let period = 0; period < 3; period++) {
    changes.push({ t: period * PERIOD + 450, side: "home" });
    changes.push({ t: period * PERIOD + 800, side: "away" });
  }
  return {
    changes,
    fightAt: rng() < 0.62 ? 600 + Math.floor(rng() * 2200) : null,
    fightSide: rng() < 0.5 ? "home" : "away",
    injuryAt: rng() < 0.45 ? 400 + Math.floor(rng() * 2400) : null,
    injurySide: rng() < 0.5 ? "home" : "away",
  };
};

/** The trailing coach pulls the goalie inside the last 100 seconds of the third, down one. */
export const shouldPull = (period: number, secondsLeft: number, mine: number, theirs: number) =>
  period === 3 && secondsLeft <= 100 && secondsLeft > 8 && theirs - mine === 1;
