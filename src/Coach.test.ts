import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { applyInput, start } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import {
  plans,
  planChange,
  gamePlan,
  answerDecision,
  applyAIRisk,
  Bench,
  promptPatch,
} from "./Coach";
import { defaults } from "./store";

const [away, home] = makeLeague();
const fresh = (managed = -1) => start(away, home, "bench-check", { managed });
it("all five game plans are distinct, reversible and replayable without a save migration", () => {
  const g = fresh(0),
    replay = structuredClone(g);
  const seen = new Set<string>();
  for (const plan of plans) {
    const patch = planChange(g.coaches[0], plan);
    expect(applyInput(g, { tick: g.tick, side: 0, source: "human", patch })).toBe(true);
    expect(gamePlan(g.coaches[0])).toBe(plan);
    seen.add(JSON.stringify(g.coaches[0]));
  }
  expect(seen.size).toBe(5);
  for (const command of g.commands) expect(applyInput(replay, command)).toBe(true);
  expect(g).toEqual(replay);
});
it("accepts one bench answer only for the original team, tick and prompt", () => {
  const g = fresh(0);
  g.prompt = "Opening strategy";
  const before = structuredClone(g);
  expect(answerDecision(g, 1, g.prompt, g.tick, true)).toBe(false);
  expect(answerDecision(g, 0, g.prompt, g.tick + 1, true)).toBe(false);
  expect(answerDecision(g, 0, "Power play", g.tick, false)).toBe(false);
  expect(g).toEqual(before);
  expect(answerDecision(g, 0, g.prompt, g.tick, true)).toBe(true);
  expect(g.coaches[0].forecheck).toBe(3);
  expect(g.prompt).toBe("");
  expect(answerDecision(g, 0, before.prompt, g.tick, true)).toBe(false);
  expect(answerDecision(before, 0, before.prompt, before.tick, false)).toBe(true);
  expect(before.commands).toHaveLength(0);
});

it.each([-1, 0, 1])(
  "records each AI risk change once and preserves the managed bench %i",
  (side) => {
    const g = fresh(side);
    const replay = structuredClone(g);
    if (side >= 0) replay.prompt = g.prompt = "Opening strategy";
    applyAIRisk(g, 50);
    expect(g.commands).toHaveLength(0);
    applyAIRisk(g, 85);
    applyAIRisk(g, 85);
    expect(g.commands).toHaveLength(side < 0 ? 2 : 1);
    expect(g.coaches.map((c) => c.risk)).toEqual([side === 0 ? 50 : 85, side === 1 ? 50 : 85]);
    expect(g.prompt).toBe(replay.prompt);
    for (const command of g.commands) expect(applyInput(replay, command)).toBe(true);
    expect(g).toEqual(replay);
  },
);

it("displays the risk saved with the game even after changing a different game", () => {
  const g = fresh();
  applyAIRisk(g, 25);
  const snapshot = structuredClone(g);
  const html = renderToStaticMarkup(
    createElement(Bench, {
      g,
      prefs: { ...defaults, aiRisk: 85 },
      season: false,
      changed: vi.fn(),
      update: vi.fn(),
    }),
  );
  expect(html).toContain('aria-valuetext="Cautious, 25"');
  expect(html).toContain("Custom");
  expect(g).toEqual(snapshot);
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
