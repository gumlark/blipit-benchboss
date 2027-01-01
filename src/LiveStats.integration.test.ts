import { expect, it } from "vitest";
import { createElement } from "react";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { renderToStaticMarkup as render } from "react-dom/server";
const renderToStaticMarkup = (children: React.ReactNode) =>
  render(createElement(GameThemeProvider, { children }));
import { makeLeague } from "@blipit/league";
import { box, start, step, simulate } from "@blipit/engine";
import { LiveStats, PlayerDetails, playerLine, previousTotals } from "./LiveStats";

function setup() {
  const [a, b, c] = makeLeague("line-card", 3);
  const past = start(c, b, "past", { id: "past", periodSeconds: 8, otSeconds: 5 });
  simulate(past);
  const entry = { teams: past.teams, box: box(past), seasonId: "season" };
  // Transfer a forward to a different team and slot. A reserve did not dress.
  a.players[2] = { ...a.players[2], id: c.players[0].id, name: "Current winger" };
  const current = start(a, b, "present", { id: "present", periodSeconds: 12, otSeconds: 6 });
  return { current, entry };
}
it("adds a transferred skater's current work once and never rewrites either game", () => {
  const { current, entry } = setup();
  const old = entry.box.stats[0];
  const snapshot = JSON.stringify(entry);
  const previous = previousTotals([entry, entry], current.id);
  expect(old.toi).toBeGreaterThan(0);
  expect(playerLine(current, 2, previous)).toMatchObject({
    p: { name: "Current winger" },
    games: 1,
    v: old,
  });
  for (let i = 0; i < 20; i++) step(current);
  const line = playerLine(current, 2, previous);
  expect(line.games).toBe(2);
  expect(line.v.toi).toBeCloseTo(old.toi + current.stats[2].toi);
  expect(playerLine(current, 2).games).toBe(1);
  expect(playerLine(current, 19, previous).games).toBe(0);
  simulate(current);
  const final = { teams: current.teams, box: box(current), seasonId: "" };
  const copy = JSON.stringify(current);
  const after = previousTotals([final, entry, final], current.id);
  for (let i = 0; i < 40; i++)
    expect(playerLine(current, i, after)).toEqual(playerLine(current, i, previous));
  expect(JSON.stringify(current)).toBe(copy);
  expect(JSON.stringify(entry)).toBe(snapshot);
});
it("keeps both named benches distinct and limits career rows to today's dressed players", () => {
  const { current, entry } = setup();
  current.teams[1].name = current.teams[0].name;
  const markup = renderToStaticMarkup(
    createElement(LiveStats, {
      game: current,
      side: 0,
      previous: previousTotals([entry], current.id),
      scope: "Career",
      changeScope: () => {},
      changeSide: () => {},
      onPlayer: () => {},
    }),
  );
  expect(markup).toContain("Away · " + current.teams[0].name);
  expect(markup).toContain("Home · " + current.teams[1].name);
  expect(markup).toContain("Current winger");
  expect(markup.match(/class="link"/g)).toHaveLength(20);
  expect(markup).not.toContain(entry.teams[0].players[1].name);
});
it("presents skater percentages, condition, bench ratings and current decision", () => {
  const { current } = setup();
  Object.assign(current.stats[2], {
    goals: 2,
    shots: 8,
    assists: 3,
    plus: 2,
    fo: 6,
    draws: 10,
    shifts: 4,
    toi: 159,
  });
  const markup = renderToStaticMarkup(
    createElement(PlayerDetails, { game: current, index: 2, initial: "Live" }),
  );
  for (const label of [
    "RW",
    "Line 1",
    "Shoots",
    "25.0%",
    "+2",
    "60.0%",
    "0:40",
    "Energy",
    "Confidence",
    "Reaction",
    "Previous task",
    "Ratings and tendencies",
    "Aggression",
    "Creativity",
  ])
    expect(markup).toContain(label);
  expect(markup).toContain("<dt>Points</dt><dd>5</dd>");
  expect(markup).not.toContain("Shots faced");
});
it("uses weighted career goalie rates and shows unplayed as unavailable", () => {
  const { current, entry } = setup();
  const slot = 38;
  Object.assign(entry.box.stats[slot], { against: 30, saves: 29, toi: 3600 });
  Object.assign(current.stats[slot], { against: 10, saves: 9, toi: 1800 });
  const previous = previousTotals([entry], current.id);
  const card = (index: number) =>
    renderToStaticMarkup(
      createElement(PlayerDetails, { game: current, previous, index, initial: "Career" }),
    );
  const goalie = card(slot);
  for (const label of ["Catches", "Shots faced", "95.0%", "1.33", "Games", "Shutouts"])
    expect(goalie).toContain(label);
  expect(goalie).not.toContain("Faceoffs");
  expect(card(19)).toContain("<dt>Save %</dt><dd>—</dd>");
  expect(card(19)).not.toMatch(/NaN|Infinity/);
});
