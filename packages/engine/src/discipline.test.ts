import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  start,
  step,
  frame,
  assess,
  whistle,
  runPenalties,
  powerGoal,
  shootout,
  score,
  roll,
  type Game,
} from "./index";
import {
  adjudicateFight,
  altercation,
  callInfraction,
  infraction,
  creaseInterference,
  awayFromPuck,
  isEjected,
} from "./discipline";

const [visitors, hosts] = makeLeague("discipline");
function matchup() {
  const g = start(visitors, hosts, "rules");
  while (g.phase !== "play") step(g);
  g.puck.owner = 20;
  return g;
}
function live(g: Game) {
  for (let k = 0; k < 50 && g.phase !== "play"; k++) step(g);
  expect(g.phase).toBe("play");
}
function target(g: Game, fn: () => boolean) {
  for (let n = 0; n < 50000; n++) {
    if (fn()) return;
    g.tick++;
  }
  throw new Error("unreachable branch");
}
it("gives two fighting majors, no loss of strength, stops the clock and holds both until a subsequent whistle", () => {
  const g = matchup(),
    time = g.clock;
  expect(adjudicateFight(g, 0, 20)).toBe(true);
  expect(g.stats[0].pim).toBe(5);
  expect(g.stats[20].pim).toBe(5);
  expect(g.strength).toEqual([5, 5]);
  expect(frame(g).fight).toMatchObject({ a: 0, b: 20 });
  const replay = frame(g);
  live(g);
  expect(g.clock).toEqual(time);
  expect(g.fight).toBeUndefined();
  expect(replay.fight?.a).toBe(0);
  expect(g.active[0]).not.toContain(0);
  expect(g.active[1]).not.toContain(20);
  for (let t = 0; t < 1500; t++) runPenalties(g);
  expect(g.penalties.map((p) => p.remaining)).toEqual([0, 0]);
  whistle(g, "Covered", { x: 69, y: 22 });
  expect(g.penalties).toHaveLength(0);
});
it("orders an instigating minor before matching majors and starts the personal ten only after the major", () => {
  const g = matchup();
  expect(adjudicateFight(g, 0, 20, { instigator: 0 })).toBe(true);
  expect(g.strength).toEqual([4, 5]);
  expect(g.stats[0].pim).toEqual(17);
  expect(g.spot.x).toBe(-69);
  for (let t = 0; t < 600; t++) runPenalties(g);
  expect(g.strength).toEqual([5, 5]);
  expect(g.penalties.map((p) => p.remaining)).toEqual([300, 600, 180]);
  for (let t = 0; t < 1500; t++) runPenalties(g);
  expect(g.penalties.map((p) => p.remaining)).toEqual([0, 600, 0]);
  runPenalties(g);
  expect(g.penalties[1].remaining).toBeCloseTo(599.8);
});
it("expires only a live minor after a power-play goal and leaves the instigator's major and ten", () => {
  const g = matchup();
  adjudicateFight(g, 0, 20, { instigator: 20 });
  expect(powerGoal(g, 0)).toBe(true);
  expect(powerGoal(g, 0)).toBe(false);
  expect(g.strength).toEqual([5, 5]);
  expect(g.penalties.filter((p) => p.i === 20).map((p) => p.remaining)).toEqual([300, 600]);
});
it("ejects an aggressor, the third man and participants of the subsequent fight with legal replacements", () => {
  const g = matchup();
  expect(
    adjudicateFight(g, 0, 20, { instigator: 0, aggressor: 0, thirdMan: 1, secondary: [12, 32] }),
  ).toBe(true);
  expect(g.ejected.sort((a, b) => a - b)).toEqual([0, 1, 12, 32]);
  expect(g.stats[0].pim).toBe(27);
  expect(g.stats[1].pim).toBe(10);
  expect(g.stats[32].pim).toBe(15);
  live(g);
  expect(g.active.map((ids) => ids.length)).toEqual([5, 6]);
  for (const i of g.active.flat()) {
    expect(isEjected(g, i)).toBe(false);
    expect(i % 20).toBeLessThan(20);
  }
  g.phase = "shootout";
  g.coaches[0].order = [0, 1, 12, 4];
  shootout(g);
  expect(g.events.filter((e) => e.kind === "shootout").at(-1)?.player).toBe(4);
});
it("applies game misconduct for the second instigation or the third major, never just the second major", () => {
  for (const n of [1, 2]) {
    const g = matchup();
    for (let j = 0; j < n; j++) assess(g, 0, "Major", "Fighting", true);
    g.penalties = [];
    expect(adjudicateFight(g, 0, 20)).toBe(true);
    expect(isEjected(g, 0)).toBe(n === 2);
  }
  const g = matchup();
  assess(g, 0, "Minor", "Instigating");
  g.penalties = [];
  adjudicateFight(g, 0, 20, { instigator: 0 });
  expect(g.ejected).toEqual([0]);
});
it("checks the late-instigator boundary in period three, regular OT and playoff overtime", () => {
  for (const [period, clock, ejected] of [
    [2, 30, false],
    [3, 300.2, false],
    [3, 300, true],
    [4, 900, true],
    [6, 1200, true],
  ] as const) {
    const g = matchup();
    g.period = period;
    g.clock = clock;
    g.rules.playoff = period > 4;
    expect(adjudicateFight(g, 0, 20, { instigator: 0 })).toBe(true);
    expect(isEjected(g, 0)).toEqual(ejected);
    expect(g.stats[0].pim).toEqual(17);
  }
});
it("rejects an off-ice skater, a goalie, teammate, duplicate participant and a second fight during a delayed call", () => {
  const g = matchup();
  expect(adjudicateFight(g, 0, 24)).toBe(false);
  expect(adjudicateFight(g, 18, 20)).toBe(false);
  expect(adjudicateFight(g, 0, 1)).toBe(false);
  expect(adjudicateFight(g, 0, 20, { thirdMan: 0 })).toBe(false);
  expect(adjudicateFight(g, 0, 20, { secondary: [0, 21] })).toBe(false);
  expect(callInfraction(g, 0, "Hooking", "double")).toBe(false);
  expect(callInfraction(g, 0, "Tripping", "major")).toBe(false);
  expect(callInfraction(g, 0, "Slashing", "minor")).toBe(true);
  expect(g.delayed).toBeTruthy();
  expect(adjudicateFight(g, 0, 20)).toBe(false);
  expect(g.penalties).toHaveLength(0);
});
it("keeps a delayed dismissal pending until the whistle, even on a goal, and bars the offender from returning", () => {
  for (const [foul, sanction] of [
    ["Slew-footing", "match"],
    ["Cross-checking", "majorGame"],
  ] as const) {
    const g = matchup();
    expect(callInfraction(g, 0, foul, sanction)).toEqual(true);
    expect(g.delayed?.kind).toBe("Major");
    expect(isEjected(g, 0)).toEqual(false);
    score(g, 20);
    expect(isEjected(g, 0)).toEqual(true);
    expect(g.stats[0].pim).toEqual(15);
    expect(g.penalties).toHaveLength(1);
    expect(g.penalties[0].remaining).toBe(300);
    expect(powerGoal(g, 1)).toBe(false);
    live(g);
    expect(g.active[0]).not.toContain(0);
    g.penalties[0].remaining = 0.2;
    step(g);
    expect(g.active[0]).not.toContain(0);
    expect(g.active[0]).toHaveLength(6);
  }
});
it("only substitutes for matching minors with a time penalty already up or in three-on-three overtime", () => {
  for (const mode of ["regulation", "penalty", "ot"]) {
    const g = matchup();
    if (mode === "penalty") assess(g, 3, "Minor", "Slashing");
    if (mode === "ot") g.period = 4;
    target(g, () => roll(g, 48, 0) < 0.045);
    infraction(g, 0, 20);
    expect(g.strength).toEqual(mode === "ot" ? [3, 3] : mode === "penalty" ? [4, 5] : [4, 4]);
    expect(g.stoppage).toMatch(/Coincidental/);
  }
});
it("requires a real breakaway beyond the defending zone and awards a goal on an empty net", () => {
  for (const mode of ["goalie", "blocked", "empty"]) {
    const g = matchup();
    g.puck.owner = 0;
    Object.assign(g.players[0], { x: 60, y: 4, vx: 19 });
    Object.assign(g.players[20], { x: 57, y: 4, vx: 14 });
    if (mode === "blocked") Object.assign(g.players[21], { x: 67, y: 0 });
    if (mode === "empty") g.active[1] = g.active[1].filter((i) => i % 20 < 18);
    target(g, () => roll(g, 48, 20) > 0.25 && roll(g, 48, 20) < 0.48 && roll(g, "dive", 0) > 0.016);
    infraction(g, 20, 0);
    if (mode === "blocked") expect(g.delayed?.reason).toBe("Tripping");
    else if (mode === "empty") {
      expect(g.goals[0].type).toBe("EN");
      expect(g.shots[0]).toBe(1);
    } else {
      expect(g.approach).toMatchObject({ kind: "penaltyShot", shooter: 0, stage: "setup" });
      expect(g.events.some((e) => e.kind === "penaltyShot")).toBe(false);
      for (let n = 0; n < 35 && g.approach; n++) step(g);
      expect(g.events.filter((e) => e.kind === "penaltyShot")).toHaveLength(1);
    }
  }
});
it("uses spatial gates for off-puck interference, keeper contact and a premature bench change", () => {
  const g = matchup();
  Object.assign(g.players[1], { x: 40, y: 0, vx: 18, vy: 0 });
  Object.assign(g.players[21], { x: 43, y: 0, vx: 0, vy: 0 });
  target(g, () => awayFromPuck(g, 1, 21));
  expect(g.delayed?.reason).toBe("Interference");
  const h = matchup();
  h.puck.x = -69;
  Object.assign(h.players[20], { x: -86, y: 1, vx: -8 });
  Object.assign(h.players[18], { x: -87, y: 0 });
  target(h, () => creaseInterference(h));
  expect(h.stoppage).toBe("Goaltender interference");
  const j = matchup();
  Object.assign(j.players[0], { x: -18, y: -34, replacement: 3 });
  target(j, () => creaseInterference(j));
  expect(j.delayed?.reason).toContain("Too many men");
  expect(j.delayed?.i).not.toBe(0);
});
it("can trigger and replay a fight via the live hard-hit hook with no command or global random state", () => {
  const g = matchup();
  target(g, () => altercation(g, 0, 20));
  const h = matchup();
  h.tick = g.tick;
  expect(altercation(h, 0, 20)).toBe(true);
  expect(g.events).toEqual(h.events);
});
