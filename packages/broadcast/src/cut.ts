import type { TapeEvent } from "../../engine/src/types";

const ALWAYS = new Set([
  "period-start",
  "period-end",
  "game-end",
  "goal",
  "penalty",
  "fight",
  "injury",
  "goalie-pull",
  "line-change",
  "shot-on-goal",
]);

/**
 * The watched night, not the raw dump.
 * Faceoffs only after a whistle. Hits are a few, not every check.
 * Misses and blocks stay off the call so the picture can sit.
 */
export const forBroadcast = (events: TapeEvent[]): TapeEvent[] => {
  let whistle = true;
  let hits = 0;
  const out: TapeEvent[] = [];
  for (const event of events) {
    if (event.k === "faceoff") {
      if (whistle) out.push(event);
      whistle = false;
      continue;
    }
    if (event.k === "hit") {
      if (hits < 6 && (event.pid ?? 0) % 3 === 0) {
        out.push(event);
        hits += 1;
      }
      continue;
    }
    if (event.k === "missed-shot" || event.k === "blocked-shot") continue;
    if (!ALWAYS.has(event.k)) continue;
    out.push(event);
    if (event.k === "goal" || event.k === "penalty" || event.k === "period-start" || event.k === "fight") {
      whistle = true;
    }
  }
  return out;
};
