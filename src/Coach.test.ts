import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import {
  applyInput,
  approachResultTick,
  coach,
  horn,
  shootout,
  start,
  startPenaltyShot,
  step,
  whistle,
  type Game,
} from "@blipit/engine";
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

function lines(g: Game, season = true) {
  const html = renderToStaticMarkup(
    createElement(GameThemeProvider, {
      children: createElement(Bench, {
        g,
        season,
        prefs: defaults,
        changed: vi.fn(),
        update: vi.fn(),
      }),
    }),
  );
  const selector = html.match(/Goaltender<select([^>]*)>/)?.[1];
  const button = html.match(/<button([^>]*)>(?:Pull|Return) goalie<\/button>/)?.[1];
  expect(selector).toBeDefined();
  expect(button).toBeDefined();
  const reason = html.match(/<p[^>]*id="([^"]+-goalie)"[^>]*role="status"[^>]*>([^<]*)<\/p>/);
  if (reason) {
    for (const control of [selector, button])
      expect(control).toContain(`aria-describedby="${reason[1]}"`);
    if (button?.includes("disabled") || selector?.includes("disabled"))
      expect(reason[0]).toContain('tabindex="0"');
  }
  return {
    switchLocked: selector!.includes("disabled"),
    pullLocked: button!.includes("disabled"),
    reason: reason?.[2],
  };
}

function extraPeriod(playoff = false) {
  const g = start(away, home, "extra", { managed: 0, playoff });
  g.period = 4;
  g.periods.push([0, 0], [0, 0], [0, 0]);
  g.phase = "play";
  return g;
}

it("warns about the league point before a pull and unlocks a return at the next whistle", () => {
  const g = extraPeriod();
  const initial = lines(g);
  expect(initial.pullLocked).toBe(false);
  expect(initial.reason).toContain("forfeits the overtime point");
  expect(initial.reason).toContain("delayed penalty");
  expect(coach(g, 0, { pull: true })).toBe(true);
  expect(lines(g)).toMatchObject({ pullLocked: true, switchLocked: false });
  expect(lines(g).reason).toContain("Wait for a stoppage");
  expect(coach(g, 0, { pull: false })).toBe(false);
  whistle(g, "Puck out of play", { x: 0, y: 0 });
  expect(lines(g).pullLocked).toBe(false);
  expect(coach(g, 0, { pull: false })).toBe(true);
});

it("reserves standings advice for regular-season overtime and observes the extra-attacker prompt", () => {
  const exhibition = extraPeriod();
  expect(coach(exhibition, 0, { pull: true })).toBe(true);
  expect(lines(exhibition, false).pullLocked).toBe(true);
  expect(lines(exhibition, false).reason).not.toContain("point");
  for (const g of [fresh(0), extraPeriod(true)]) {
    g.phase = "play";
    expect(coach(g, 0, { pull: true })).toBe(true);
    expect(lines(g)).toEqual({ switchLocked: false, pullLocked: false, reason: undefined });
    expect(coach(g, 0, { pull: false })).toBe(true);
  }
  const g = fresh(0);
  g.prompt = "Extra attacker";
  expect(lines(g).pullLocked).toBe(true);
  expect(lines(g).reason).toContain("extra attacker prompt");
});

it("waits for the penalty-shot result, then lets the coach choose the next goalie", () => {
  const g = fresh(0);
  startPenaltyShot(g, 20);
  const result = approachResultTick(g.approach!);
  for (let i = 0; i < result; i++) {
    if (i === 0 || i === result - 1) {
      expect(lines(g).switchLocked).toBe(true);
      expect(lines(g).reason).toContain("after the penalty shot");
      expect(coach(g, 0, { goalie: 19 })).toBe(false);
    }
    step(g);
  }
  expect(["save", "goal"]).toContain(g.approach?.stage);
  expect(lines(g).switchLocked).toBe(false);
  expect(coach(g, 0, { goalie: 19 })).toBe(true);
  expect(g.approach?.goalie).toBe(18);
});

it("allows a pre-shootout choice but keeps the goalie fixed between attempts", () => {
  const g = extraPeriod();
  g.clock = 0;
  horn(g);
  expect(g.phase).toBe("shootout");
  expect(lines(g)).toMatchObject({ switchLocked: false, pullLocked: true });
  expect(lines(g).reason).not.toContain("overtime point");
  expect(coach(g, 0, { goalie: 19 })).toBe(true);
  shootout(g, true);
  expect(lines(g).switchLocked).toBe(true);
  const result = approachResultTick(g.approach!);
  for (let i = g.tick; i < result; i++) step(g);
  expect(["save", "goal"]).toContain(g.approach?.stage);
  expect(lines(g)).toMatchObject({ switchLocked: true, pullLocked: true });
  expect(lines(g).reason).toContain("locked for the rest of the shootout");
  expect(coach(g, 0, { goalie: 18 })).toBe(false);
});
