import { it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeLeague, newStats, type Team } from "@blipit/league";
import type { RecordGame } from "./store";
import { Records, careerGames, careers, clubRecord, leaders } from "./Records";
const teams = makeLeague("archive", 3);
const [a, b, c] = teams;
function game(id: string, away: Team = a, home: Team = b, score = [3, 1], period = 3): RecordGame {
  const stats = Array.from({ length: 40 }, newStats);
  stats[0].goals = score[0];
  stats[0].toi = 1200;
  stats[20].goals = score[1];
  stats[20].toi = 1200;
  stats[18].toi = 3600;
  stats[18].against = 25;
  stats[18].saves = 25 - score[1];
  stats[38].toi = 3600;
  stats[38].against = 18;
  stats[38].saves = 18 - score[0];
  return {
    teams: [away, home],
    seasonId: "",
    box: {
      id,
      seed: id,
      teams: [away.id, home.id],
      score,
      period,
      periods: [score],
      shootout: [0, 0],
      stats,
      shots: [18, 25],
      goals: [],
      forfeit: -1,
    },
  };
}
it("counts only appearances for a club and preserves the career across a move", () => {
  const first = game("one"),
    transfer = structuredClone(c);
  transfer.players[0] = { ...a.players[0], name: "After transfer" };
  const later = game("two", transfer, b);
  const history = [later, first, first];
  const player = a.players[0].id;
  expect(careerGames(history, undefined, player)).toHaveLength(2);
  expect(careerGames(history, a.id, player)).toEqual([first]);
  expect(careerGames(history, b.id, player)).toHaveLength(0);
  expect(careerGames(history, a.id, a.players[19].id)).toHaveLength(0);
  expect(careers(history).find((row) => row.p.id === player)).toMatchObject({
    games: 2,
    p: { name: "After transfer" },
    v: { goals: 6 },
  });
  expect(careers(history, a.id).find((row) => row.p.id === player)).toMatchObject({
    games: 1,
    v: { goals: 3 },
  });
});
it("computes last ten in history order, with overtime forfeits as losses", () => {
  const games = Array.from({ length: 12 }, (_, i) => game("g" + i));
  games[0] = game("an OT loss", b, a, [4, 3], 4);
  games[1] = game("another OT loss", a, b, [2, 3], 4);
  games[2] = game("empty net OT", a, b, [1, 2], 4);
  games[2].box.forfeit = 0;
  expect(clubRecord(games, a.id)).toMatchObject({
    gp: 12,
    w: 9,
    l: 1,
    ot: 2,
    streak: "OTL2",
    last10: "7–1–2",
  });
  expect(clubRecord(games, c.id)).toMatchObject({ gp: 0, streak: "—" });
});
it("applies goalie sample minimums to rate categories only", () => {
  const rows = careers([game("one")]);
  expect(leaders(rows, "Save percentage").map((row) => row.club)).toEqual([a.id]);
  expect(leaders(rows, "Goals against average").map((row) => row.club)).toEqual([a.id]);
  expect(leaders(rows, "Saves")).toHaveLength(2);
  expect(leaders(rows, "Points").map((row) => row.club)).toEqual([a.id, b.id]);
});
it("renders scoped records, a goalie alone and helpful missing cases", () => {
  const page = (path: string) =>
    renderToStaticMarkup(
      createElement(Records, { path, teams, go: () => {}, records: [game("one")] }),
    );
  expect(page("/stats")).toContain("Career leaders");
  expect(page("/stats/" + a.id)).toContain("Edit team");
  const goalie = page("/stats/" + a.id + "/players/" + a.players[18].id);
  expect(goalie).toContain("Goalies");
  expect(goalie).not.toContain("Skaters");
  expect(page("/stats/" + a.id + "/players/" + a.players[19].id)).toContain("No ice time");
  expect(page("/stats/missing")).toContain("Record unavailable");
  expect(page("/stats/players/missing")).toContain("Record unavailable");
  expect(page("/stats/game/one")).toContain("Scoring summary");
});
it("distinguishes away and home tabs when clubs use the same nickname", () => {
  const g = game("shared", a, { ...b, name: a.name });
  const page = renderToStaticMarkup(
    createElement(Records, { path: "/stats/game/shared", teams, records: [g], go: () => {} }),
  );
  expect(page).toContain("Away · " + a.name);
  expect(page).toContain("Home · " + a.name);
});
