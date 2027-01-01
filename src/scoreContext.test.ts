import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { frame, info, start } from "@blipit/engine";
import { eventLabel, scoreContext } from "./scoreContext";
const [a, b] = makeLeague();
const g = start(a, b, "clocks");
it("uses the personnel on the historical ice for extra attackers and delayed calls", () => {
  const f = frame(g);
  expect(scoreContext(f, g, false)).toBe("5 v 5");
  const forward = f.players.find((p) => p.i === 18)!;
  forward.i = forward.slot = 6;
  expect(scoreContext(f, g, false)).toBe("6 v 5 · " + a.abbr + " EN");
  f.strength = [4, 5];
  f.players = f.players.filter((p) => p.i !== 0);
  expect(scoreContext(f, g, false, true)).toBe("5 ON 5 · " + a.abbr + " EN");
  expect(scoreContext(f, g, true)).toBe("");
});
it("ends the overtime strength display when the shootout begins", () => {
  const f = { ...frame(g), strength: [3, 3], attempts: [1, 0], shootout: [1, 0] };
  expect(scoreContext(f, g, false)).toBe("Round 1");
  expect(scoreContext(f, g, true, true)).toBe("SO");
});
it("presents the ordered shooters without mutating existing event histories", () => {
  const e = {
    ...g.events[0],
    kind: "coach" as const,
    side: 1 as const,
    text: "FRB · order 0,1,3,2,4",
  };
  expect(eventLabel(g, e)).toBe(
    "FRB · Shootout order · " + [0, 1, 3, 2, 4].map((n) => info(g, n + 20).name).join(", "),
  );
  expect(e.text).toBe("FRB · order 0,1,3,2,4");
});

it("distinguishes intermission, sudden death and penalty shots while leaving invalid orders alone", () => {
  const f = frame(g);
  expect(scoreContext({ ...f, phase: "intermission" }, g, false)).toBe("Break");
  expect(scoreContext({ ...f, attempts: [3, 3] }, g, false)).toBe("Sudden death");
  const attempt = {
    ...f,
    approach: {
      kind: "penaltyShot",
      shooter: 1,
      goalie: 38,
      round: 1,
      started: 5,
      stage: "setup",
    } as const,
  };
  expect(scoreContext(attempt, g, false)).toBe("Penalty shot");
  expect(scoreContext(attempt, g, false, true)).toBe("");
  const event = { ...g.events[0], kind: "coach" as const, side: 0, text: "order 0,18,2" };
  expect(eventLabel(g, event)).toBe(event.text);
  expect(eventLabel(g, { ...event, side: -1 })).toBe(event.text);
});
