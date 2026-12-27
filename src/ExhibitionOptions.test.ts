import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { makeLeague } from "@blipit/league";
import { ExhibitionOptions, ExhibitionDownloads } from "./ExhibitionOptions";
import { defaults, type Prefs } from "./store";

const pair = makeLeague().slice(0, 2);
function setup(view: Prefs["view"], mode: Prefs["audio"]["mode"], managed = -1, teams = pair) {
  const prefs = { ...defaults, view, audio: { ...defaults.audio, mode } };
  return renderToStaticMarkup(
    createElement(GameThemeProvider, {
      children: createElement(
        Fragment,
        null,
        createElement(ExhibitionOptions, {
          pair: teams,
          managed,
          manage: vi.fn(),
          prefs,
          update: vi.fn(),
        }),
        createElement(ExhibitionDownloads, { prefs }),
      ),
    }),
  );
}

it("labels each side with the selected club and keeps the managed side when clubs swap", () => {
  const output = setup("Classic", "TV");
  expect(output.match(/role="radiogroup"/g)).toHaveLength(3);
  expect(output.match(/type="radio"/g)).toHaveLength(9);
  expect(output.match(/checked=""/g)).toHaveLength(3);
  expect(output).toMatch(/<input(?=[^>]*aria-label="Watch only")(?=[^>]*checked)/);
  for (const choice of ["Evening", "Classic"])
    expect(output).toMatch(new RegExp('<input(?=[^>]*value="' + choice + '")(?=[^>]*checked)'));
  const swapped = setup("Classic", "TV", 0, [...pair].reverse());
  const checked = swapped.match(/<input[^>]*checked[^>]*>/g)?.join("");
  expect(checked).toContain("Away (" + pair[1].city + " " + pair[1].name + ")");
  expect(swapped).toContain("Home (" + pair[0].city + " " + pair[0].name + ")");
});

it.each([
  ["Classic", "TV", false, false],
  ["Radio", "Radio", true, false],
  ["Radio", "Off", false, false],
  ["3D", "Radio", true, true],
  ["3D", "Off", false, true],
] as const)(
  "offers only applicable offline actions for %s with %s",
  (view, mode, voices, arena) => {
    const output = setup(view, mode);
    expect(output).toContain("Announcers");
    expect(output.includes("Offline broadcast")).toBe(voices);
    expect(output.includes("Download 3D for offline play")).toBe(arena);
    const buttons = output.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(Number(voices) + Number(arena));
    for (const button of buttons) expect(button).toContain('type="button"');
  },
);
