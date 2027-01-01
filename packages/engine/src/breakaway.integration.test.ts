import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  assess,
  box,
  coach,
  dir,
  eventHash,
  frame,
  horn,
  penaltyShot,
  shootout,
  side,
  simulate,
  start,
  startPenaltyShot,
  step,
  validApproach,
  type Game,
} from "./index";

const [away, home] = makeLeague("approach");
const quick = (seed: string) => start(away, home, seed, { periodSeconds: 12, otSeconds: 6 });
const restore = (g: Game): Game => JSON.parse(JSON.stringify(g));
function advance(g: Game, until: (g: Game) => boolean, limit = 1000) {
  for (let i = 0; !until(g) && i < limit; i++) step(g);
  expect(until(g)).toBe(true);
}
const result = (g: Game) => g.approach?.stage === "goal" || g.approach?.stage === "save";

it("stages a real foul and goal during regulation, without advance results or live clock time", () => {
  const [a, b] = makeLeague();
  const g = start(a, b, "rush-2577");
  advance(g, (g) => !!g.approach, 100);
  const first = frame(g),
    a0 = first.approach!;
  expect(a0).toMatchObject({
    kind: "penaltyShot",
    stage: "setup",
    round: 1,
    shooter: 2,
    goalie: 38,
  });
  expect(first.players.map((p) => p.i)).toEqual([2, 38]);
  expect(first.puck).toMatchObject({ x: 0, y: 0, owner: -1 });
  expect(first.players.find((p) => p.i === 38)!.x).toBe(89);
  const stats = structuredClone(g.stats),
    count = g.events.length;
  const stages = new Set(),
    depths = new Set();
  let x = 0;
  while (!result(g) && g.tick - first.tick < 40) {
    const f = frame(g),
      a = f.approach!;
    expect(validApproach(g)).toBe(true);
    expect(g.events.length).toBe(count);
    expect(g.stats).toEqual(stats);
    expect(f.shots).toEqual(first.shots);
    expect(f.score).toEqual(first.score);
    expect(f.clock).toBe(first.clock);
    expect(f.puck.x).toBeGreaterThanOrEqual(x);
    expect(f.puck.x).toBeLessThan(89);
    expect(f.puck.owner).toBe(a.stage === "skate" ? 2 : -1);
    const shooter = f.players.find((p) => p.i === 2)!;
    if (a.stage === "skate")
      expect(Math.hypot(f.puck.x - shooter.x, f.puck.y - shooter.y)).toBeLessThan(2.5);
    if (a.stage === "release") expect(shooter.action).toBe("shoot");
    depths.add(f.players.find((p) => p.i === 38)!.x);
    stages.add(a.stage);
    x = f.puck.x;
    step(g);
  }
  expect(stages).toEqual(new Set(["setup", "skate", "release"]));
  expect(depths.size).toBeGreaterThan(5);
  expect(first.approach!.stage).toBe("setup");
  expect(g.approach!.stage).toBe("goal");
  expect(g.puck.x).toBeGreaterThan(89.125);
  expect(g.clock).toBe(first.clock);
  expect(g.stats[2].shots).toBe(stats[2].shots + 1);
  expect(g.stats[38].against).toBe(stats[38].against + 1);
  expect(g.stats[38].saves).toBe(stats[38].saves);
  expect(g.goals.at(-1)).toMatchObject({ player: 2, type: "PS", helpers: [] });
  expect(g.events.filter((e) => e.kind === "penaltyShot")).toEqual([
    expect.objectContaining({ tick: g.tick, player: 2, other: 38, x: g.puck.x }),
  ]);
  advance(g, (g) => g.phase === "play", 30);
  expect(g.approach).toBeUndefined();
  expect(g.priorUnits).toBeUndefined();
  expect(g.active.map((u) => u.length)).toEqual([6, 6]);
  expect(g.clock).toBe(first.clock);
});

it("matches the immediate ruling on saves, freezes manpower and restores a JSON checkpoint during flight", () => {
  const g = quick("glove");
  advance(g, (g) => g.phase === "play");
  g.period = 2;
  g.periods.push([0, 0]);
  assess(g, 20, "Minor", "Holding");
  const direct = restore(g);
  penaltyShot(direct, 0);
  startPenaltyShot(g, 0);
  expect(g.players[g.approach!.goalie].x).toBe(89 * dir(g, 0));
  advance(g, (g) => g.approach?.stage === "release", 30);
  const resumed = restore(g);
  for (const state of [g, resumed]) {
    expect(validApproach(state)).toBe(true);
    advance(state, result, 4);
    expect(state.stats).toEqual(direct.stats);
    expect(state.penalties).toEqual(direct.penalties);
    expect(state.score).toEqual(direct.score);
    expect(state.stats[38].saves).toBe(1);
    expect(state.approach?.stage).toBe("save");
    expect(state.puck.x).toBeLessThan(-83);
    expect(state.puck.x).toBeGreaterThan(-89);
    expect(state.players[38].action).toBe("save");
    expect(state.puck.owner).toBe(-1);
    expect(state.spot).toEqual({ x: -69, y: 22 });
    simulate(state);
  }
  expect(eventHash(g)).toBe(eventHash(resumed));
  expect(box(g)).toEqual(box(resumed));
});

it("holds the period horn through a penalty shot on the last playing tick", () => {
  const g = quick("last");
  advance(g, (g) => g.phase === "play");
  g.clock = 0;
  startPenaltyShot(g, 22);
  advance(g, result, 28);
  expect(g.period).toBe(1);
  expect(g.clock).toBe(0);
  expect(g.puck.x).toBeLessThan(-80);
  advance(g, (g) => g.phase === "intermission", 25);
  expect(
    g.events.filter((e) => ["penaltyShot", "intermission"].includes(e.kind)).map((e) => e.kind),
  ).toEqual(["penaltyShot", "intermission"]);
  expect(g.approach).toBeUndefined();
});

it("steps a real six-round shootout, with first-period ends and only completed results in each frame", () => {
  const g = quick("rush-36");
  advance(g, (g) => g.phase === "shootout");
  const frozen = (state: Game) =>
    state.stats.map((p) => [p.goals, p.shots, p.saves, p.against, p.toi]);
  const stats = frozen(g),
    shots = [...g.shots];
  const cards = [0, 0],
    tallies = [0, 0];
  let previous = -1,
    checkpoint: Game | undefined;
  while (g.phase === "shootout" && g.tick < 2000) {
    step(g);
    const f = frame(g),
      a = f.approach;
    expect(validApproach(g)).toBe(true);
    expect(f.clock).toBe(0);
    if (!a) continue;
    const s = side(a.shooter),
      d = s ? -1 : 1;
    expect(f.players.map((p) => p.i)).toEqual(s ? [a.goalie, a.shooter] : [a.shooter, a.goalie]);
    expect(d * g.players[a.goalie].x).toBeGreaterThan(80);
    if (!result(g)) {
      expect(a.round).toBe(cards[s] + 1);
      expect(f.score).toEqual([0, 0]);
      expect(g.events.some((e) => e.tick >= a.started && e.kind === "shootout")).toBe(false);
      if (a.round === 4 && !checkpoint && a.stage === "skate") checkpoint = restore(g);
    } else if (previous !== a.started) {
      previous = a.started;
      expect(a.round).toBe(++cards[s]);
      tallies[s] += Number(a.stage === "goal");
      expect(g.events.filter((e) => e.tick === g.tick && e.kind === "shootout")).toEqual([
        expect.objectContaining({ player: a.shooter, other: a.goalie, x: f.puck.x }),
      ]);
      expect(d * f.puck.x > 89.125).toBe(a.stage === "goal");
    }
    expect(f.attempts).toEqual(cards);
    expect(f.shootout).toEqual(tallies);
    f.attempts!.fill(900);
    f.shootout!.fill(900);
    a.round = 800;
    expect(g.approach!.round).toBeLessThan(800);
    expect(g.attempts).toEqual(cards);
    expect(g.shootout).toEqual(tallies);
  }
  expect(cards).toEqual([6, 6]);
  expect(g.score).toEqual([0, 1]);
  expect(frozen(g)).toEqual(stats);
  expect(g.shots).toEqual(shots);
  expect(g.goals).toEqual([]);
  expect(g.phase).toBe("final");
  expect(checkpoint).toBeDefined();
  expect(eventHash(simulate(checkpoint!))).toBe(eventHash(g));
  expect(box(checkpoint!)).toEqual(box(g));
});

it("clinches as soon as an unanswered score is insurmountable, but allows a sudden death reply", () => {
  const clinch = simulate(quick("rush-1"));
  expect(clinch.attempts).toEqual([2, 2]);
  expect(clinch.shootout).toEqual([2, 0]);
  expect(clinch.score).toEqual([1, 0]);
  const death = quick("rush-10");
  advance(death, (g) => g.attempts[0] === 4);
  expect(death.attempts).toEqual([4, 3]);
  expect(death.shootout[0]).toBeGreaterThan(death.shootout[1]);
  expect(death.phase).toBe("shootout");
  expect(death.score).toEqual([0, 0]);
  simulate(death);
  expect(death.attempts).toEqual([4, 4]);
  expect(death.score).toEqual([1, 0]);
});

it("locks the keeper and respects eligible shooters when the coach edits the next order", () => {
  const g = quick("orders");
  g.period = 4;
  horn(g);
  coach(g, 0, { order: [0, 1, 2] });
  advance(g, (g) => !!g.approach);
  expect(g.approach!.shooter).toBe(0);
  expect(coach(g, 1, { goalie: g.coaches[1].goalie === 18 ? 19 : 18 })).toBe(false);
  expect(coach(g, 0, { order: [2, 0, 1] })).toBe(true);
  advance(g, (g) => g.approach?.round === 2);
  expect(g.approach!.shooter).toBe(2);
});

it("lets both lists recycle after the smaller pool's last eligible shooter", () => {
  const g = quick("skaters");
  g.period = 4;
  horn(g);
  g.ejected = Array.from({ length: 15 }, (_, k) => k + 3);
  g.coaches[1].order = [3, 4, 5];
  g.attempts = [4, 3];
  shootout(g);
  expect(g.events.filter((e) => e.kind === "shootout").at(-1)!.player).toBe(23);
});

it("rejects malformed persisted shooters, goals from the future and foreign prior units", () => {
  const g = quick("store");
  advance(g, (g) => g.phase === "play");
  startPenaltyShot(g, 0);
  expect(validApproach(restore(g))).toBe(true);
  for (const patch of [
    { shooter: 19 },
    { goalie: 18 },
    { stage: "goal" },
    { started: g.tick + 1 },
    { round: -1 },
  ])
    expect(validApproach({ ...g, approach: { ...g.approach!, ...patch } } as Game)).toBe(false);
  expect(validApproach({ ...g, priorUnits: [[20], [21]] })).toBe(false);
  advance(g, result);
  expect(validApproach(g)).toBe(true);
  expect(validApproach({ ...g, wait: 200 })).toBe(false);
});

it.each(["rush-2577", "rush-21", "rush-627"])(
  "replays %s from real setup, release and goal checkpoints with identical clocks, workload and events",
  (seed) => {
    const [a, b] = makeLeague();
    // A new release path changes which games tie. Keep the full replays
    // in goalie.test.ts and the five-round and four-round scorelines here.
    const g = start(a, b, seed, seed === "rush-21" ? { periodSeconds: 12, otSeconds: 6 } : {}),
      shootout = seed !== "rush-2577";
    if (seed === "rush-627") {
      // Recreate the original overtime horn. Attempt draws depend on this
      // exact tick. The engine still selects and resolves every shooter.
      g.tick = 20192;
      g.period = 4;
      g.clock = 0;
      g.score = [2, 2];
      g.periods = [
        [1, 1],
        [1, 1],
        [0, 0],
        [0, 0],
      ];
      g.shots = [33, 22];
      horn(g);
    }
    advance(g, (g) => g.approach?.kind === (shootout ? "shootout" : "penaltyShot"), 21000);
    const snapshots = new Map<string, Game>();
    const workload = (g: Game) => g.players.map((p) => [p.energy, p.shift, g.stats[p.i].toi]);
    const stopped = workload(g),
      clock = g.clock,
      period = g.period,
      penalties = structuredClone(g.penalties);
    do {
      if (g.approach && !snapshots.has(g.approach.stage))
        snapshots.set(g.approach.stage, restore(g));
      expect(validApproach(g)).toBe(true);
      expect(g.clock).toBe(clock);
      expect(g.period).toBe(period);
      expect(g.penalties).toEqual(penalties);
      expect(workload(g)).toEqual(stopped);
      if (g.phase === "final" || !g.approach) break;
      step(g);
    } while (g.tick < 22000);
    expect(g.tick).toBeLessThan(22000);
    if (shootout) {
      const rounds = seed === "rush-21" ? 5 : 4;
      expect(g.attempts).toEqual([rounds, rounds]);
      expect(g.shootout).toEqual(seed === "rush-21" ? [1, 2] : [2, 1]);
      expect(g.events.filter((e) => e.kind === "shootout" && e.player >= 0)).toHaveLength(
        2 * rounds,
      );
      expect(g.phase).toBe("final");
    }
    for (const stage of ["setup", "release", "goal"]) {
      const saved = snapshots.get(stage)!;
      expect(saved).toBeDefined();
      expect(validApproach(saved)).toBe(true);
      advance(saved, (saved) => saved.tick === g.tick);
      expect(frame(saved)).toEqual(frame(g));
      expect(workload(saved)).toEqual(workload(g));
      expect(eventHash(saved)).toBe(eventHash(g));
      expect(saved.stats).toEqual(g.stats);
      if (shootout) expect(box(saved)).toEqual(box(g));
    }
  },
);
