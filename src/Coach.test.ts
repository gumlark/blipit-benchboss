import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { defaults } from "./store";
import { expect, it, vi } from "vitest";
import { coach, overtime, type Coach, type Game } from "@blipit/engine";
import {
  Bench,
  ManagerDecision,
  answerDecision,
  applyAIRisk,
  gamePlan,
  planChange,
  promptPatch,
} from "./Coach";

vi.mock(
  "@blipit/engine",
  () =>
    ({ coach: vi.fn<typeof coach>(), overtime: vi.fn<typeof overtime>() }) satisfies Pick<
      typeof import("@blipit/engine"),
      "coach" | "overtime"
    >,
);
const staff = (): Coach => ({
  strategy: "Balanced",
  forecheck: 2,
  pressure: 50,
  breakout: "Carry",
  special: "Umbrella",
  line: -1,
  pair: -1,
  match: false,
  goalie: 18,
  pull: false,
  timeout: false,
  order: [0, 1, 2, 3, 4],
  risk: 50,
});
function fresh(managed: number): Game {
  const context = {
    managed,
    coaches: [staff(), staff()],
    prompt: "",
    tick: 4,
    phase: "play",
  } satisfies Pick<Game, "managed" | "coaches" | "prompt" | "tick" | "phase">;
  const players = [51, 82, 67, 24, 91].map(
    (shot) => ({ shot }) satisfies Pick<Game["teams"][number]["players"][number], "shot">,
  );
  const teams = [{ players }, { players }] as Game["teams"];
  return { ...context, teams } as Game;
}
it("delegates only current decisions and delegates risk only to the unmanaged bench", () => {
  const g = fresh(0);
  g.prompt = "Opening strategy";
  const send = vi.mocked(coach).mockReturnValue(true);
  expect(answerDecision(g, 0, g.prompt, g.tick - 1, true)).toBe(false);
  expect(send).not.toHaveBeenCalled();
  expect(answerDecision(g, 0, g.prompt, g.tick, true)).toBe(true);
  expect(send).toHaveBeenCalledWith(g, 0, { forecheck: 3, pressure: 75 });
  applyAIRisk(g, 85);
  expect(send).toHaveBeenLastCalledWith(g, 1, { risk: 85 });
  expect(send).toHaveBeenCalledTimes(2);
});
it("clears a press when returning to ordinary attack", () => {
  const press = { ...staff(), ...planChange(staff(), "Press") };
  expect(gamePlan(press)).toBe("Press");
  expect(planChange(press, "Attack")).toEqual({
    strategy: "Attack",
    forecheck: 2,
    pressure: 65,
    breakout: "Carry",
  });
});
it("proposes the best shot first without reordering a saved shootout unit", () => {
  const g = fresh(0);
  g.prompt = "Shootout order";
  const unit = [...g.coaches[0].order];
  const proposed = promptPatch(g, 0).order!;
  const rating = (slot: number) => g.teams[0].players[slot].shot;
  expect(proposed).toEqual([...unit].sort((a, b) => rating(b) - rating(a)));
  expect(g.coaches[0].order).toEqual(unit);
});

it.each(["Protect", "Counter", "Balanced", "Press", "Attack"] as const)(
  "can select %s from each existing plan",
  (target) => {
    for (const source of ["Protect", "Counter", "Balanced", "Press", "Attack"] as const) {
      const current = { ...staff(), ...planChange(staff(), source) };
      expect(gamePlan({ ...current, ...planChange(current, target) })).toBe(target);
    }
  },
);
it("leaves stale or unknown prompts alone and dismisses a current decision without sending commands", () => {
  const g = fresh(0);
  const send = vi.mocked(coach).mockClear();
  g.prompt = "Opening strategy";
  expect(answerDecision(g, 1, g.prompt, g.tick, false)).toBe(false);
  expect(answerDecision(g, 0, "Unknown", g.tick, false)).toBe(false);
  expect(answerDecision(g, 0, "Power play", g.tick, false)).toBe(false);
  expect(g.prompt).toBe("Opening strategy");
  expect(answerDecision(g, 0, g.prompt, g.tick, false)).toBe(true);
  expect(g.prompt).toBe("");
  expect(send).not.toHaveBeenCalled();
});

function panel(managed: number) {
  const g = fresh(managed);
  g.teams = ["Ice", "Fire"].map((name, i) => ({
    name,
    abbr: name.toUpperCase(),
    city: i ? "Bay" : "",
    crest: "Star",
    primary: "#112233",
    secondary: "#ffffff",
    players: Array.from({ length: 20 }, (_, index) => ({ name: name + index, shot: 50 })),
  })) as Game["teams"];
  g.stats = Array.from({ length: 40 }, () => ({ saves: 7 })) as Game["stats"];
  g.active = [[], []];
  g.score = [1, 2];
  g.icing = -1;
  vi.mocked(overtime).mockReturnValue(false);
  const props = {
    g,
    season: false,
    prefs: defaults,
    changed: vi.fn<() => void>(),
    update: vi.fn<(patch: Partial<typeof defaults>) => void>(),
  };
  const render = () =>
    renderToStaticMarkup(
      createElement(GameThemeProvider, { children: createElement(Bench, props) }),
    );
  return { g, render };
}
it("labels a pending manager decision and preserves the visible pause reason", () => {
  const { g, render } = panel(0);
  g.prompt = "Timeout";
  expect(render()).toContain("Answer the timeout prompt");
  const decision = renderToStaticMarkup(
    createElement(ManagerDecision, {
      g,
      decision: { current: null },
      count: 4,
      held: true,
      change: vi.fn<() => void>(),
    }),
  );
  expect(decision).toContain('aria-valuetext="4 seconds remaining, paused"');
  expect(decision).toContain("ICE · Your call");
  g.prompt = "";
  g.icing = 0;
  expect(render()).toContain("cannot call timeout after icing");
});
it("shows the shootout lock, final state and live overtime return restriction", () => {
  const { g, render } = panel(1);
  g.phase = "shootout";
  expect(render()).toContain("before the first shootout attempt");
  g.approach = { kind: "shootout", stage: "skate", started: 2, round: 1, shooter: 0, goalie: 38 };
  expect(render()).toContain("locked for the rest of the shootout");
  g.approach = undefined;
  g.phase = "final";
  expect(render()).toContain("The game is over.");
  g.phase = "play";
  g.coaches[1].pull = true;
  vi.mocked(overtime).mockReturnValue(true);
  expect(render()).toContain("Wait for a stoppage");
});
it("reports both saved values with unequal automated benches", () => {
  const { g, render } = panel(-1);
  g.coaches[0].risk = 25;
  g.coaches[1].risk = 80;
  expect(render()).toContain("Saved values are ICE 25 and FIRE 80");
});
