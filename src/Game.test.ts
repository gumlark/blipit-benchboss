import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { simulate, start, step, type Game } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { Match } from "./Game";
import { defaults, type Prefs } from "./store";

afterEach(() => vi.unstubAllGlobals());

function control(game: Game, view: Prefs["view"]) {
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
  const html = renderToStaticMarkup(
    createElement(GameThemeProvider, {
      children: createElement(Match, {
        slot: { game, seasonId: "", time: 1, label: "Exhibition" },
        records: [],
        prefs: { ...defaults, view },
        settings: false,
        update: vi.fn(),
        go: vi.fn(),
        save: vi.fn(),
        done: vi.fn(),
        rematch: vi.fn(),
        show: vi.fn(),
      }),
    }),
  );
  const buttons = html.match(
    /<button[^>]*aria-label="(?:Next play|Skip the introductions|Skip intro and start play)"[^>]*>/g,
  );
  expect(buttons).toHaveLength(1);
  return buttons![0];
}

it.each(["Classic", "Radio", "3D"] as const)(
  "keeps %s skip available for play and warmup, disabled at a decision or final",
  (view) => {
    const [away, home] = makeLeague();
    const g = start(away, home, "winter0", { managed: 0 });
    const opening = control(g, view);
    expect(opening).toContain(
      view === "Classic"
        ? "Next play"
        : view === "3D"
          ? "Skip intro and start play"
          : "Skip the introductions",
    );
    expect(opening).not.toContain("disabled");
    for (let i = 0; i < 100 && !g.prompt; i++) step(g);
    expect(g.prompt).toBe("Opening strategy");
    expect(control(g, view)).toContain("disabled");
    g.prompt = "";
    expect(control(g, view)).not.toContain("disabled");
    const final = simulate(start(away, home, "winter0", { periodSeconds: 30, otSeconds: 10 }));
    expect(control(final, view)).toContain("disabled");
  },
);
