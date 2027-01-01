import { it, expect } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  start,
  step,
  simulate,
  box,
  eventHash,
  frame,
  coach,
  assess,
  shootout,
  horn,
  score,
  penaltyShot,
  whistle,
} from "./index";
const [a, b] = makeLeague();
const match = () => start(a, b, "spark", { periodSeconds: 100, otSeconds: 30 });
it("presents, resumes and advances the same fixed-step match without consuming draws", () => {
  const instant = simulate(match()),
    watched = match();
  for (let n = 0; n < 320; n++) {
    step(watched);
    frame(watched);
  }
  const resumed = simulate(JSON.parse(JSON.stringify(watched)));
  expect(eventHash(resumed)).toBe(eventHash(instant));
  expect(box(resumed)).toEqual(box(instant));
  expect(resumed.score[0]).not.toBe(resumed.score[1]);
});
it("replays validated commands by tick, strategy changes possession choices", () => {
  const g = match();
  expect(coach(g, 0, { goalie: 23 })).toBe(false);
  for (let k = 0; k < 15; k++) step(g);
  coach(g, 0, { breakout: "Chip", strategy: "Attack", pressure: 99, goalie: 19 });
  simulate(g);
  const copy = match();
  while (copy.phase !== "final") {
    for (const c of g.commands)
      if (c.source === "human" && copy.tick === c.tick) coach(copy, c.side, c.patch);
    step(copy);
  }
  expect(eventHash(copy)).toEqual(eventHash(g));
  expect(g.stats[19].toi).toBeGreaterThan(0);
  expect(g.shots).not.toEqual(simulate(match()).shots);
});
it("extends tied postseason overtime and ends on a sudden-death goal", () => {
  const p = start(a, b, "post", { playoff: true });
  p.period = 4;
  p.periods = Array.from({ length: 4 }, () => [0, 0]);
  horn(p);
  expect(p.phase).toBe("intermission");
  for (let i = 0; i < 36; i++) step(p);
  expect(p.period).toBe(5);
  expect(p.strength).toEqual([5, 5]);
  score(p, 0);
  expect(p.phase).toBe("final");
});
it("records penalty shots, no shootout skater goals or shots, and coincidentals", () => {
  const g = match();
  assess(g, 0, "Major", "Fight", true);
  assess(g, 21, "Major", "Fight", true);
  whistle(g, "Roughing", { x: 0, y: 0 });
  expect(g.strength).toEqual([5, 5]);
  penaltyShot(g, 2);
  expect(g.stats[2].shots).toBe(1);
  const h = match();
  h.phase = "shootout";
  for (let i = 0; i < 60 && h.phase === "shootout"; i++) shootout(h);
  expect(h.goals).toHaveLength(0);
  expect(h.score[0] + h.score[1]).toBe(1);
  expect(h.shots).toEqual([0, 0]);
});
