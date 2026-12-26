import { describe, it, expect } from "vitest";
import { frame, start, startPenaltyShot, step } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { Tape } from "@blipit/sports-core/playback";
import { captureReplay, newTape, replayCursor, crossingGoal, playbackRate } from "./replay";

describe("replay timing", () => {
  it("runs the highlight reel at normal speed without changing the manual choice", () => {
    expect([null, 0, 1, null].map((chapter) => playbackRate("0.25×", chapter))).toEqual([
      0.25, 1, 1, 0.25,
    ]);
  });
  it("waits for the scoring sample, never a seek, rewind or shootout tally", () => {
    const [a, b] = makeLeague("onair");
    const previous = frame(start(a, b, "onair9"));
    const next = { ...previous, tick: previous.tick + 1, score: [1, 0] as [number, number] };
    expect(crossingGoal(previous, next)).toBe(true);
    expect(crossingGoal(next, previous)).toBe(false);
    expect(crossingGoal(previous, { ...next, tick: next.tick + 1 })).toBe(false);
    expect(crossingGoal(previous, { ...next, attempts: [1, 0] })).toBe(false);
  });
  it("keeps time on a slow display and presents the last frame before returning", () => {
    const frame = replayCursor(0, 44, 1, 1000);
    expect([1200, 1470, 3900, 9500, 11200, 13000].map(frame)).toEqual([1, 2, 14, 42, 43, 44]);
  });
  it.each([0.25, 0.5, 1, 2])("restarts at the scrubbed frame at %s×", (rate) => {
    const frame = replayCursor(7, 10, rate, 20000);
    expect([0, 1, 2, 3].map((i) => frame(20000 + (i * 200) / rate))).toEqual([7, 8, 9, 10]);
  });
});
describe("highlight follow-through", () => {
  it("keeps a bounded post-roll without moving the live playback window", () => {
    const tape = new Tape<number>(4, 2);
    for (let i = 0; i < 10; i++) tape.capture(i, i === 4);
    expect(tape.frames).toEqual([6, 7, 8, 9]);
    expect(tape.highlights).toEqual([[1, 2, 3, 4, 5, 6]]);
    const plain = new Tape<number>(3);
    plain.capture(1, true);
    plain.capture(2);
    expect(plain.highlights).toEqual([[1]]);
  });
  it.each([0, 20])("retains the full outcome and no subsequent draw for penalty taker %i", (i) => {
    const [a, b] = makeLeague("approach");
    const game = start(a, b, "angles-4");
    while (game.phase !== "play") step(game);
    startPenaltyShot(game, i);
    const tape = newTape();
    while (game.approach) {
      const f = frame(game);
      captureReplay(tape, f, f.event === "goal");
      step(game);
    }
    expect(tape.highlights).toHaveLength(1);
    expect(tape.highlights[0].at(-1)?.approach?.stage).toBe(i === 0 ? "goal" : "save");
  });
  it("gives a sudden-death winner a display tail without altering the final snapshot", () => {
    const [a, b] = makeLeague();
    const f = frame(start(a, b, "ending"));
    f.phase = "final";
    f.wait = 20;
    f.score = [2, 1];
    f.signal = "Goal · center ice";
    const initial = structuredClone(f);
    const tape = newTape();
    captureReplay(tape, f, true);
    expect(tape.highlights[0]).toHaveLength(7);
    expect(tape.frames.at(-1)).toMatchObject({
      clock: f.clock,
      score: [2, 1],
      wait: 14,
      event: "",
    });
    expect(f).toEqual(initial);
  });
});
