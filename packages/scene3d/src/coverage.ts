import type { Frame } from "@blipit/engine";

// lineUp moves the puck before the faceoff event. The intermediate path
// across the entire rink is not a pass and must never be interpolated.
export function resetShot(before: Frame, after: Frame) {
  return (
    after.tick < before.tick ||
    after.tick - before.tick > 8 ||
    after.period !== before.period ||
    (!after.approach &&
      after.phase === "faceoff" &&
      (after.wait ?? 0) <= 4 &&
      (before.phase !== "faceoff" || (before.wait ?? 0) > 4)) ||
    before.approach?.started !== after.approach?.started
  );
}
export function cameraEnd(previous: number, x: number, reset = false, approachEnd?: number) {
  if (approachEnd) return Math.sign(approachEnd);
  if (!reset && previous && Math.abs(x) < 24) return previous;
  return Math.sign(x) || previous || 1;
}
// A coaching entry, penalty release or final can follow a goal in the same
// step. The restart countdown still identifies the actual crossing frame.
const creaseEvent = (f: Frame) =>
  f.saveContact ||
  f.event === "goal" ||
  f.event === "post" ||
  (f.wait === 20 && f.signal?.startsWith("Goal ·"));
// Plan from recorded data so scrubbing backward produces the same cut. Never
// look through a highlight splice at a different period or an earlier shift.
export function replayAngle(tape: readonly Frame[], pos: number) {
  const now = tape[pos];
  if (!now || now.fight) return "Director";
  if (now.approach) return "High slot";
  if (now.phase === "faceoff" && (now.wait ?? 5) <= 4) return "Draw";
  let anchor: Frame | undefined;
  for (let i = pos; i < Math.min(tape.length, pos + 12); i++) {
    const f = tape[i];
    if (
      i > pos &&
      (resetShot(tape[i - 1], f) ||
        f.tick <= tape[i - 1].tick ||
        f.tick - tape[i - 1].tick > 3 ||
        f.event === "faceoff")
    )
      break;
    if (creaseEvent(f)) {
      anchor = f;
      break;
    }
  }
  if (!anchor)
    for (let i = pos - 1; i >= Math.max(0, pos - 8); i--) {
      const f = tape[i];
      if (
        resetShot(f, tape[i + 1]) ||
        f.tick >= tape[i + 1].tick ||
        tape[i + 1].tick - f.tick > 3 ||
        tape[i + 1].event === "faceoff"
      )
        break;
      if (creaseEvent(f)) {
        anchor = f;
        break;
      }
    }
  if (anchor) {
    // Lock the chosen end for the entire insert. A long clearance should not
    // whip the reverse camera through 180 degrees.
    if (now.puck.x * anchor.puck.x <= 0 || Math.abs(now.puck.x) < 39) return "Rinkside";
    if (anchor.saveContact) return "High slot";
    return "Goal line";
  }
  return "Rinkside";
}

/** A chosen station is authoritative, including during a stoppage. */
export function coverage(
  f: Frame,
  station: string,
  reduced: boolean,
  replay: string | undefined,
  drawAge: number,
) {
  if (station !== "Director") return station;
  if (reduced) return "Wide";
  if (f.fight) return "Director";
  // The rules hold the game clock in the faceoff phase during penalty shots.
  // Their countdown is time to the shot, never time to another puck drop.
  if (f.approach) return "High slot";
  if (replay) return replay;
  if (f.phase === "intermission") {
    // Hold a four-second bench view between the end-of-period wide
    // and the next line-up. Alternate the clubs across the two breaks.
    if (f.signal === "Intermission" && f.wait !== undefined && f.wait <= 27 && f.wait >= 8)
      return f.period % 2 ? "Away bench" : "Home bench";
    return "Wide";
  }
  if (f.phase === "final") return "Wide";
  if (f.phase === "faceoff") {
    if ((f.wait ?? 0) <= 4 || f.signal === "Opening draw") return "Draw";
    if (f.signal?.startsWith("Goal ·")) return "Goal line";
    if (f.infraction !== undefined) return "Penalty call";
    if (f.signal?.startsWith("Covered by") && (!f.saveContact || f.tick >= f.saveContact.tick))
      return "Crease";
    return "Director";
  }
  if (drawAge >= 0 && drawAge < 7) return "Draw";
  return "Director";
}
