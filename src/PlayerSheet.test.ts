import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { expect, it } from "vitest";
import { createSeason, makeLeague, newStats, type Box } from "@blipit/league";
import { PlayerSheet } from "./PlayerSheet";
import type { RecordGame } from "./store";

const first = createSeason({
  teams: makeLeague("career-archive", 8, "Mix", 80),
  id: "league",
  name: "Northern",
  seed: "career-archive",
  days: 14,
  qualifiers: 4,
  managed: -1,
});

function archive(count: number, selectedYear?: number, slot = 0, extras = false) {
  const seasons = Array.from({ length: count }, (_, i) => {
    const year = i + 1;
    const games = [false, true].map((playoff) => {
      const id = year + (playoff ? "-playoffs" : "-regular");
      const box: Box = {
        id,
        teams: first.teams.slice(0, 2).map((t) => t.id),
        seed: id,
        goals: [],
        stats: Array.from({ length: 40 }, () => newStats()),
        score: [1, 0],
        shots: [25, 28],
        periods: [
          [1, 0],
          [0, 0],
          [0, 0],
        ],
        shootout: [0, 0],
        period: 3,
        forfeit: -1,
      };
      Object.assign(box.stats[0], { toi: 180, goals: 1 });
      Object.assign(box.stats[18], { toi: 3600, saves: 28, against: 28, shutouts: 1 });
      return {
        id,
        day: playoff ? 15 : 1,
        home: 1,
        away: 0,
        seed: id,
        series: playoff ? "final" : undefined,
        box,
      };
    });
    return { ...first, year, id: "northern-" + year, games };
  });
  const team = first.teams[0];
  const records: RecordGame[] = extras
    ? ["removed-league", ""].map((seasonId) => ({
        seasonId,
        teams: [team, first.teams[1]],
        box: { ...seasons[0].games[0].box, id: seasonId || "exhibition" },
      }))
    : [];
  return renderToStaticMarkup(
    createElement(GameThemeProvider, {
      children: createElement(PlayerSheet, {
        seasons,
        team,
        player: team.players[slot],
        go: () => {},
        records,
        origin: selectedYear
          ? { season: seasons[selectedYear - 1], index: 0, slot, playoffs: true, change: () => {} }
          : undefined,
      }),
    }),
  );
}

it("counts seasons once, keeps both phases together and never folds away totals or game logs", () => {
  const eight = archive(8);
  expect(eight).not.toContain("Show all 8 seasons");
  expect(eight.match(/aria-label="Northern, Season /g)).toHaveLength(16);
  const nine = archive(9);
  expect(nine).toContain("Show all 9 seasons");
  expect(nine.match(/aria-label="Northern, Season /g)).toHaveLength(10);
  expect(nine).toContain("Season 5 · Playoffs");
  expect(nine).not.toContain("Season 4");
  expect(nine).toContain('aria-label="Career · Regular season"');
  expect(nine).toContain("All games · 18 games");
  expect(nine).toContain('scope="rowgroup"');
  expect(nine).toMatch(/<table[^>]*aria-label="Skating by season"/);
});

it("keeps the selected older playoff year visible with the goalie table and its matching log", () => {
  const card = archive(10, 2, 18);
  expect(card).not.toContain("Show all 10 seasons");
  expect(card.match(/aria-label="Northern, Season /g)).toHaveLength(20);
  expect(card).toMatch(/<table[^>]*aria-label="Goaltending by season"/);
  expect(card).toContain("Also in Northern, Season 2 · Playoffs");
  expect(card).toContain("Northern · Season 2 · Playoffs · 1 game");
  expect(card).toContain('aria-label="Goaltending game log"');
});

it("keeps deleted leagues, exhibitions and playoff totals distinct from the career line", () => {
  const card = archive(2, undefined, 0, true);
  for (const label of [
    "Earlier leagues · Phase unknown",
    "Career · Regular season",
    "Playoffs",
    "Exhibition",
    "All games",
  ])
    expect(card).toContain(`aria-label="${label}"`);
  expect(card).toContain("All games · 6 games");
});
