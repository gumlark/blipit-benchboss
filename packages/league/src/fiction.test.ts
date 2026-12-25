import { describe, expect, it } from "vitest";
import { narrate, projectCounts } from "../../engine/src/index";
import { makeLeague } from "./fiction";
import { dress } from "./roster";

const NHL_CLUBS = [
  "Bruins", "Sabres", "Flames", "Hurricanes", "Blackhawks", "Avalanche", "Blue Jackets",
  "Stars", "Red Wings", "Oilers", "Panthers", "Kings", "Wild", "Canadiens", "Predators",
  "Devils", "Islanders", "Rangers", "Senators", "Flyers", "Penguins", "Sharks", "Kraken",
  "Blues", "Lightning", "Maple Leafs", "Canucks", "Golden Knights", "Capitals", "Jets",
  "Coyotes", "Mammoth",
];

describe("makeLeague", () => {
  const world = makeLeague();

  it("makes sixteen invented clubs and no NHL nickname", () => {
    expect(world.teams).toHaveLength(16);
    const names = world.teams.map((team) => team.name);
    expect(new Set(names).size).toBe(16);
    for (const team of world.teams) {
      expect(NHL_CLUBS.some((club) => team.name.includes(club))).toBe(false);
    }
  });

  it("is the same league every time", () => {
    expect(makeLeague().teams.map((team) => team.name)).toEqual(world.teams.map((team) => team.name));
  });

  it("dresses a full game-night list from invented players", () => {
    const night = dress(world.players.filter((player) => player.team === world.teams[0]!.abbrev));
    expect(night.forwards).toHaveLength(12);
    expect(night.defense).toHaveLength(6);
    expect(night.goalies).toHaveLength(2);
    expect(night.scratches.length).toBeGreaterThan(0);
  });

  it("has not played a season yet", () => {
    expect(world.league.played).toBe(0);
    expect(world.schedule.every((game) => game.state === "FUT")).toBe(true);
    expect(world.schedule.length).toBe(240);
  });

  it("plays each rival once at home and once away, from one seed", () => {
    const again = makeLeague();
    expect(again.schedule.map((game) => game.seed)).toEqual(world.schedule.map((game) => game.seed));
    expect(new Set(world.schedule.map((game) => game.seed)).size).toBe(240);
    const homes = new Map<string, number>();
    for (const game of world.schedule) {
      const key = [game.home, game.away].sort().join(":");
      homes.set(key, (homes.get(key) ?? 0) + (game.home < game.away ? 1 : 2));
    }
    for (const mark of homes.values()) expect(mark).toBe(3);
    expect(homes.size).toBe(120);
  });

  it("plays the same score and the same tape from a game's seed", () => {
    const game = world.schedule[0]!;
    const home = world.teams.find((team) => team.abbrev === game.home)!;
    const away = world.teams.find((team) => team.abbrev === game.away)!;
    const cards = (abbrev: string) => {
      const night = dress(world.players.filter((player) => player.team === abbrev));
      return [...night.forwards, ...night.defense].map((player) => ({
        id: player.id,
        last: player.last,
        pos: player.pos,
        g: player.g ?? 0,
        a: player.a ?? 0,
        sog: player.sog ?? 0,
        pim: player.pim ?? 0,
        fo: player.fo ?? 0,
      }));
    };
    const input = { seed: game.seed, home: home.rates, away: away.rates, league: world.league };
    const counts = projectCounts(input);
    const replay = projectCounts(input);
    expect(replay.scoreboard).toEqual(counts.scoreboard);
    expect(replay.outcome).toBe(counts.outcome);
    const tape = narrate({
      ...input,
      counts,
      skaters: { home: cards(game.home), away: cards(game.away) },
      goalies: {
        home: dress(world.players.filter((player) => player.team === game.home)).goalies[0]?.id,
        away: dress(world.players.filter((player) => player.team === game.away)).goalies[0]?.id,
      },
    });
    const end = tape[tape.length - 1]!;
    expect(end.k).toBe("game-end");
    expect(end.hs).toBe(counts.scoreboard.home);
    expect(end.as).toBe(counts.scoreboard.away);
    const second = narrate({
      ...input,
      counts,
      skaters: { home: cards(game.home), away: cards(game.away) },
      goalies: {
        home: dress(world.players.filter((player) => player.team === game.home)).goalies[0]?.id,
        away: dress(world.players.filter((player) => player.team === game.away)).goalies[0]?.id,
      },
    });
    expect(second.map((event) => `${event.k}:${event.tr}:${event.pid ?? ""}`)).toEqual(
      tape.map((event) => `${event.k}:${event.tr}:${event.pid ?? ""}`),
    );
  });
});
