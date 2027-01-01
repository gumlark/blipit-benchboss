import { expect, it } from "vitest";
import { routeFor, eligible, actionFor, summary } from "./usagePolicy";

it.each([
  ["/", "/"],
  ["/teams/private/edit", "/teams/:team/edit"],
  ["/teams/new", "/teams/new"],
  ["/leagues/private/teams/a/players/b", "/leagues/:league"],
  ["/game/league/secret", "/game/league/:game"],
  ["/help/typed-text", "/help"],
  ["/stats/someone", "/stats"],
  ["/invented/id", undefined],
  ["/teams/private/edit?seed=secret", undefined],
  ["/teams/new#private", undefined],
  ["/gameplay", undefined],
])("reports only a known template for %s", (input, expected) => {
  expect(routeFor(input!)?.path).toBe(expected);
});

const visit = {
  host: "benchboss.blipit.net",
  protocol: "https:",
  online: true,
  automated: false,
  agent: "Mozilla/5.0",
  dnt: null,
  gpc: false,
  excluded: false,
  build: true,
};
it("separates production and staging from previews, bots, tests and opt-outs", () => {
  expect(eligible(visit)).toBe("production");
  expect(eligible({ ...visit, host: "staging.benchboss.blipit.net" })).toBeUndefined();
  for (const blocked of [
    { host: "preview.vercel.app" },
    { host: "benchboss.blipit.net.example" },
    { protocol: "http:" },
    { online: false },
    { automated: true },
    { agent: "HeadlessChrome" },
    { agent: "GPTBot" },
    { agent: "ChatGPT-User" },
    { agent: "Claude-Web" },
    { agent: "" },
    { dnt: "1" },
    { gpc: true },
    { excluded: true },
    { build: false },
  ]) {
    expect(eligible({ ...visit, ...blocked })).toBeUndefined();
  }
});
it("counts only known controls and never uses button text or arbitrary ids", () => {
  expect(actionFor("home-new-game-button")).toBe("exhibition");
  expect(actionFor("private-name")).toBeUndefined();
  expect(actionFor("__proto__")).toBeUndefined();
  expect(actionFor("constructor")).toBeUndefined();
});
it("projects only bounded game facts", () => {
  const game = { managed: 0, teams: ["private"], seed: "private" };
  expect(summary(game.managed, "3D", true)).toEqual({
    manager: "on",
    view: "broadcast",
    competition: "league",
  });
  expect(summary(-1, "Radio", false)).toEqual({
    manager: "off",
    view: "radio",
    competition: "exhibition",
  });
});
