import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GameThemeProvider, HomeHero, LeagueRows } from "@gumlark/blipit-components/game";
import { expect, it } from "vitest";
import { start } from "@blipit/engine";
import { createSeason, makeLeague } from "@blipit/league";
import { homeLeagues } from "./homeLeagues";
import { DynastyBrand, dynastyTheme, SiteHeader } from "./siteChrome";
import { Footer } from "./Footer";
import { dynasty } from "./identity";
import type { Slot } from "./store";

it("pairs the directory's hockey title with the local horizontal logo", () => {
  const brand = renderToStaticMarkup(createElement(DynastyBrand));
  expect(brand).toContain('data-game="dynasty"');
  expect(brand).toContain('src="/logo.svg"');
  expect(brand).toContain('alt="BlipIt Bench Boss Hockey"');
});

it("marks league games as part of Leagues and preserves update controls next to the release link", () => {
  const go = () => {
    throw Error("Navigation should wait for a user action");
  };
  const header = renderToStaticMarkup(
    createElement(GameThemeProvider, {
      overrides: dynastyTheme,
      children: createElement(SiteHeader, {
        path: "/game/league/winter",
        inGame: true,
        settings: null,
        onPanelChange: () => {},
        go,
      }),
    }),
  );
  expect(header).toContain("sports-header");
  expect(header).toContain("BlipIt Bench Boss Hockey Home · Beta");
  expect(header).toContain('class="dynasty-beta">Beta</span>');
  expect(header).toMatch(/<a\b(?=[^>]+href="\/leagues")(?=[^>]+aria-current="page")/);
  expect(header.match(/aria-current=/g)).toHaveLength(1);
  const footer = renderToStaticMarkup(
    createElement(GameThemeProvider, {
      overrides: dynastyTheme,
      children: createElement(Footer, {
        go,
        update: createElement("button", {}, "Install update"),
      }),
    }),
  );
  expect(footer.match(/<a\b/g)).toHaveLength(6);
  expect(footer).toContain('href="/help/whats-new"');
  expect(footer).toContain("<button>Install update</button>");
  expect(footer).toContain('href="https://github.com/gumlark/blipit-benchboss/issues/new"');
});

function renderLeagues({ leagues }: ReturnType<typeof homeLeagues>) {
  return renderToStaticMarkup(
    createElement(GameThemeProvider, {
      overrides: dynastyTheme,
      children: createElement(
        Fragment,
        null,
        createElement(HomeHero, {
          name: dynasty.name,
          title: dynasty.name,
          tagline: "Chase the Cup.",
          art: { desktop: "/rush.jpg", phone: "/rush-phone.jpg" },
          leagues,
          onExhibition: () => {},
        }),
        createElement(LeagueRows, { leagues }),
      ),
    }),
  );
}

it("keeps each active league game and just the latest exhibition available to the shared home", () => {
  const teams = makeLeague("links", 8);
  const makeSeason = (id: string) =>
    createSeason({ id, seed: id, name: id, teams, managed: 0, days: 14, qualifiers: 4 });
  const winter = makeSeason("Winter"),
    spring = makeSeason("Spring");
  const slot = (id: string, seasonId: string, time: number): Slot => ({
    game: start(teams[0], teams[1], id, { id }),
    seasonId,
    time,
    label: "Rivalry",
  });
  const slots = [
    slot("autumn", "", 10),
    slot("first", spring.id, 20),
    slot("match", winter.id, 30),
    slot("second", spring.id, 40),
    slot("latest", "", 50),
  ];
  const multiple = homeLeagues([winter, spring], slots);
  const rows = renderLeagues(multiple);
  expect(rows).toContain("Your Leagues (2)");
  expect(rows.match(/Continue (Spring|Winter)/g)).toEqual(["Continue Spring", "Continue Winter"]);
  expect(multiple.games.map(({ slot }) => slot.game.id)).toEqual([
    "second",
    "first",
    "match",
    "latest",
  ]);
  const only = homeLeagues([winter, { ...spring, champion: teams[0].id }], slots);
  const solo = renderLeagues(only);
  expect(solo).toContain("Continue Winter");
  expect(solo).toContain(teams[0].name + " · Day 1 of 14");
  expect(solo).not.toContain("home-league-row");
  expect(only.games.map(({ slot }) => slot.game.id)).toEqual(["match", "latest"]);
  const empty = renderLeagues(homeLeagues([], []));
  expect(empty).toContain("Start a League");
  expect(empty).toContain("New Exhibition Game");
  expect(empty).not.toContain("home-league-row");
});
