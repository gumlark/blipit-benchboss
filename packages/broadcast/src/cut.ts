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
 * One shot in four, a few hits, a few line changes.
 * The rest of the night stays off the call so a play can be skated.
 */
export const forBroadcast = (events: TapeEvent[]): TapeEvent[] => {
  let whistle = true;
  let hits = 0;
  let shots = 0;
  let changes = 0;
  const out: TapeEvent[] = [];
  for (const event of events) {
    if (event.k === "faceoff") {
      if (whistle) out.push(event);
      whistle = false;
      continue;
    }
    if (event.k === "hit") {
      if (hits < 4) {
        out.push(event);
        hits += 1;
      }
      continue;
    }
    if (event.k === "shot-on-goal") {
      shots += 1;
      if (shots % 4 !== 1) continue;
    }
    if (event.k === "line-change") {
      if (changes >= 4) continue;
      changes += 1;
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
