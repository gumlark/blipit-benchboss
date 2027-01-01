import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { frame, start, step } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { BroadcastReport } from "./BroadcastReport";
it("never discloses later goals, plays or full-game statistics in the TV panel during replay", () => {
  const [a, b] = makeLeague();
  const game = start(a, b, "onair9");
  const first = frame(game);
  while (!game.goals.length && game.tick < 100) step(game);
  expect(game.score).toEqual([1, 0]);
  const report = (replay: boolean) =>
    renderToStaticMarkup(
      createElement(BroadcastReport, { game, frame: replay ? first : frame(game), replay }),
    );
  const old = report(true),
    live = report(false);
  expect(old).toContain("Shots on goal");
  expect(old).toContain("Goals</th><td>0</td><td>0</td>");
  expect(old).not.toContain("Faceoffs won");
  expect(live).toContain("Goals</th><td>1</td><td>0</td>");
  expect(live).toContain("Faceoffs won");
  const goal = game.events.find((e) => e.kind === "goal")!.text;
  expect(old).not.toContain(goal);
  expect(live).toContain(goal);
});
