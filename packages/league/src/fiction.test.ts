import { describe, expect, it } from "vitest";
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
});
