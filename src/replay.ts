import { approachResultTick, type Frame } from "@blipit/engine";
import { Tape } from "@blipit/sports-core/playback";

// A busy GPU may take longer than one 200 ms tape sample to draw. Anchor
// the cursor to elapsed playback time, still displaying the outcome before
// returning to the live feed. This never advances the underlying game.
export function replayCursor(start: number, length: number, rate: number, since: number) {
  let position = start;
  return (now: number) => {
    const due = start + Math.floor(((now - since) * rate) / 200);
    position = Math.min(due, position < length - 1 ? length - 1 : length);
    return position;
  };
}

const hold = 6;
export function attemptRole(a: NonNullable<Frame["approach"]>, i: number) {
  const shooter = a.shooter === i;
  switch (a.stage) {
    case "setup":
      return shooter ? "At center ice" : "Set";
    case "skate":
      return shooter ? "Skating in" : "Tracking";
    case "release":
      return shooter ? "Shooting" : "Challenging";
    case "goal":
      return shooter ? "Scored" : "Goal against";
    case "save":
      return shooter ? "Stopped" : "Save";
  }
}
export const newTape = () => new Tape<Frame>(44, hold);

export function captureReplay(tape: Tape<Frame>, f: Frame, goal: boolean) {
  const attempt = f.approach;
  const decided =
    attempt &&
    (attempt.stage === "goal" || attempt.stage === "save") &&
    f.tick === approachResultTick(attempt);
  const highlight = goal || !!decided;
  tape.capture(f, highlight);
  if (!highlight || f.phase !== "final") return;
  // No more simulation samples follow sudden death. Continue the display
  // countdown alone so the replay can show the puck settling or being held.
  // Clock, player coordinates, score and live game tick stay untouched.
  for (let n = 1; n <= hold; n++) {
    tape.capture({ ...f, event: "", tick: f.tick + n, wait: Math.max(0, (f.wait ?? 0) - n) });
  }
}
