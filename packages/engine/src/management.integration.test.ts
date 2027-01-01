import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  start,
  step,
  bench,
  score,
  coach,
  eventHash,
  setManager,
  applyInput,
  simulate,
  type Game,
} from "./index";
import { isScreen } from "./brains";
const [a, b] = makeLeague("clubs-50", 2, "Mix", 80);
const match = () => start(a, b, "realism-50", { periodSeconds: 60 });
function play(g: Game) {
  while (g.phase !== "play") step(g);
}
it("pulls only with control while within two and recalls the goalie after a goal", () => {
  const g = match();
  play(g);
  g.period = 3;
  g.periods.push([0, 0], [0, 0]);
  g.clock = 52;
  g.score = [1, 4];
  g.puck.x = 35;
  g.puck.owner = 0;
  bench(g);
  expect(g.coaches[0].pull).toBe(false);
  g.score = [2, 4];
  g.puck.owner = 21;
  bench(g);
  expect(g.coaches[0].pull).toBe(false);
  g.puck.owner = 0;
  bench(g);
  expect(g.coaches[0].pull).toBe(true);
  score(g, 20);
  expect(g.coaches[0].pull).toBe(false);
  play(g);
  expect(g.active[0]).toContain(g.coaches[0].goalie);
});
it("requires traffic in front of the goalie between the release and the crease", () => {
  const net = { x: 86, y: 0 },
    release = { x: 58, y: 10 };
  expect(isScreen(net, release, { x: 72, y: 5 })).toBe(true);
  for (const p of [
    { x: 57, y: 10 },
    { x: 87, y: 0 },
    { x: 72, y: 8 },
    { x: 58, y: 10 },
  ])
    expect(isScreen(net, release, p)).toBe(false);
});
it("records the tick and order of a mid-game handoff between coaches and the AI", () => {
  const g = match();
  play(g);
  expect(setManager(g, 3)).toBe(false);
  expect(setManager(g, 1)).toBe(true);
  coach(g, 1, { strategy: "Attack", pressure: 94 });
  for (let j = 0; j < 60; j++) step(g);
  setManager(g, 0);
  coach(g, 0, { line: 2 });
  setManager(g, -1);
  simulate(g);
  expect(setManager(g, 1)).toBe(false);
  const copy = match();
  const inputs = g.commands.filter((c) => c.source === "human");
  while (copy.phase !== "final") {
    for (const c of inputs) if (copy.tick === c.tick) expect(applyInput(copy, c)).toBe(true);
    step(copy);
  }
  expect(eventHash(copy)).toEqual(eventHash(g));
  expect(copy.commands).toEqual(g.commands);
});
