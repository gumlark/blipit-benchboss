import { describe, it, expect } from "vitest";
import { frame, start, startPenaltyShot, step } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { Tape } from "@blipit/sports-core/playback";
import { captureReplay, newTape } from "./replay";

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
