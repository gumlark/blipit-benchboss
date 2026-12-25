import { describe, expect, it } from "vitest";
import { PATHS } from "./routes";

describe("routes", () => {
  it("gives the league, a club, a player, and a game their own address", () => {
    expect(PATHS.home).toBe("/");
    expect(PATHS.standings).toBe("/standings");
    expect(PATHS.schedule).toBe("/schedule");
    expect(PATHS.team("DOV")).toBe("/teams/DOV");
    expect(PATHS.player("DOV", 14)).toBe("/teams/DOV/players/14");
    expect(PATHS.game(3)).toBe("/games/3");
  });
});
