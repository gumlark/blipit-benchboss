import { it, expect, vi, afterEach } from "vitest";
import {
  installUsage,
  count,
  control,
  gameUsage,
  leagueUsage,
  screen,
  hasUsage,
  mountChoice,
  type Usage,
} from "./usage";
const report = vi.fn<Usage["report"]>();
const mount = vi.fn<Usage["mount"]>(() => () => {});
let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  vi.clearAllMocks();
});
it("has no side effects without an approved adapter", () => {
  expect(hasUsage()).toBe(false);
  expect(mountChoice({} as HTMLElement, false)).toBeUndefined();
  count("save_failed");
  expect(report).not.toHaveBeenCalled();
});
it("sends only projected labels and bounded totals, then detaches", () => {
  dispose = installUsage({ report, mount });
  screen("/game/league/private");
  screen("/unlisted/seed");
  control("private");
  control("header-settings");
  const season = { days: 14, teams: Array(8).fill("private"), games: Array(56).fill("private") };
  leagueUsage("league_started", season);
  season.games.push("playoff-1", "playoff-2");
  leagueUsage("league_finished", season);
  leagueUsage("league_finished", { teams: [], games: [] });
  gameUsage("game_finished", -1, "Classic", true);
  dispose();
  count("save_failed");
  expect(report.mock.calls.map(([n]) => n)).toEqual([
    { kind: "page", route: { path: "/game/league/:game", screen: "game" } },
    { kind: "control", control: "settings" },
    { kind: "league_started", teams: 8, games: 56 },
    { kind: "league_finished", teams: 8, games: 58 },
    { kind: "game_finished", details: { manager: "off", view: "classic", competition: "league" } },
  ]);
});
it("contains errors from the host", () => {
  dispose = installUsage({
    report() {
      throw Error("unavailable");
    },
    mount,
  });
  expect(() => count("storage_failed")).not.toThrow();
});
