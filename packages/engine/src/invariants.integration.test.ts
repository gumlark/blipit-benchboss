import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  assess,
  coach,
  frame,
  horn,
  runPenalties,
  shootout,
  sides,
  side,
  start,
  step,
  whistle,
  eventHash,
  simulate,
  box,
  penaltyShot,
  type Game,
} from "./index";
import { play } from "./play";
import { units } from "./brains";

const [a, b] = makeLeague("audit");
const match = (seed = "audit") => {
  const g = start(a, b, seed, { periodSeconds: 75, otSeconds: 15 });
  while (g.phase !== "play") step(g);
  return g;
};
function release(g: Game) {
  g.puck.owner = -1;
  g.last = 0;
  g.flight = "shot";
  g.shotBy = 0;
  g.touches = [0, 1, 2, 1];
  Object.assign(g.puck, { x: 88.9, y: 0, z: 0, vx: 1, vy: 0, vz: 0 });
}
// One side over two interleaved call orders. Drawing, serialization and mutating a replay frame
// cannot change the next outcome, even while another game is being stepped.
it("isolates concurrent watches, modified replay frames and arbitrary JSON checkpoints", () => {
  const game = match("replay"),
    other = match("other");
  let resumed = game;
  for (let n = 0; n < 450; n++) {
    step(resumed);
    step(other);
    if (n % 11 === 0) {
      const picture = frame(resumed);
      picture.puck.x = 999;
      picture.score.fill(99);
      picture.players.length = 0;
      expect(resumed.puck.x).not.toBe(999);
    }
    if (n % 103 === 0) resumed = JSON.parse(JSON.stringify(resumed));
  }
  for (const [actual, seed] of [
    [resumed, "replay"],
    [other, "other"],
  ] as const) {
    const expected = simulate(match(seed));
    simulate(actual);
    expect(eventHash(actual)).toBe(eventHash(expected));
    expect(box(actual)).toEqual(box(expected));
  }
});
it("keeps goals, assists, all player shots, netminders, and period totals consistent", () => {
  for (const seed of ["audit-2", "audit-3", "audit-5", "audit-7"]) {
    const g = simulate(match(seed));
    for (const s of sides) {
      const team = g.stats.slice(20 * s, 20 * s + 20);
      const regular = g.goals.filter((q) => side(q.player) === s);
      const conceded = g.goals.filter((q) => side(q.player) !== s);
      const empty = conceded.filter((q) => q.type === "EN");
      const sum = (stat: keyof (typeof team)[number]) => team.reduce((n, v) => n + v[stat], 0);
      const tiebreak = g.shootout[s] > g.shootout[1 - s] ? 1 : 0;
      expect(g.score[s]).toBe(regular.length + tiebreak);
      expect(sum("goals")).toBe(g.periods.reduce((n, p) => n + p[s], 0));
      expect(sum("assists")).toBe(regular.reduce((n, p) => n + p.helpers.length, 0));
      expect(sum("shots")).toBe(g.shots[s]);
      expect(sum("against")).toBe(g.shots[1 - s] - empty.length);
      expect(sum("saves")).toBe(g.shots[1 - s] - conceded.length);
      expect(team.every((v) => v.saves <= v.against && v.shots >= v.goals)).toBe(true);
    }
  }
});
it("requires the entire puck to clear the line, and counts no goalie shot on an empty net", () => {
  const g = match();
  coach(g, 1, { pull: true });
  units(g, 1, true);
  release(g);
  play(g);
  expect(g.puck.x).toBeCloseTo(89.1);
  expect(g.score).toEqual([0, 0]);
  play(g);
  expect(g.goals).toEqual([expect.objectContaining({ player: 0, type: "EN", helpers: [1, 2] })]);
  expect(g.stats[38].against).toBe(0);
  expect(g.stats[0].shots).toBe(1);
  expect(g.shots).toEqual([1, 0]);
});
it("calls icing except when shorthanded, protects the icing lineup and rejects a timeout", () => {
  for (const kill of [false, true]) {
    const g = match();
    release(g);
    if (kill) assess(g, 1, "Minor", "Trip");
    g.flight = "dump";
    g.icing = 0;
    Object.assign(g.puck, { vx: 4, y: 17 });
    play(g);
    if (kill) {
      expect(g.phase).toBe("play");
      continue;
    }
    expect(g.stoppage).toMatch(/Icing/);
    expect(coach(g, 0, { timeout: true })).toBe(false);
    const prior = [...g.active[0]];
    coach(g, 0, { line: 2, pair: 1 });
    units(g, 0, true);
    expect(g.active[0]).toEqual(prior);
  }
});
it("keeps penalty shots separate from power plays and allows no duplicate shootout attempts before cycling", () => {
  const g = match();
  assess(g, 21, "Minor", "Trip");
  penaltyShot(g, 0);
  expect(g.penalties).toHaveLength(1);
  expect(g.stats[0].pp).toBe(0);
  const tied = match("extra");
  tied.period = 4;
  assess(tied, 0, "Misconduct", "Unsportsmanlike conduct");
  horn(tied);
  const seen = [new Set<number>(), new Set<number>()];
  for (let n = 0; n < 80 && tied.phase === "shootout"; n++) {
    tied.tick++;
    shootout(tied);
    const last = tied.events.filter((e) => e.kind === "shootout" && e.player >= 0).at(-1)!;
    expect(last.player).not.toBe(0);
    expect(seen[last.side].has(last.player)).toBe(false);
    seen[last.side].add(last.player);
  }
  expect(tied.phase).toBe("final");
  expect(tied.score[0] + tied.score[1]).toBe(1);
  expect(tied.goals).toEqual([]);
  expect(tied.shots).toEqual([0, 0]);
});

it("carries a double-minor and a major into regular overtime and resets to three after a whistle", () => {
  const g = match();
  g.period = 3;
  g.clock = 0;
  assess(g, 0, "Double", "High sticking");
  assess(g, 1, "Major", "Boarding");
  horn(g);
  while (g.phase === "intermission") step(g);
  expect(g.period).toBe(4);
  expect(g.strength).toEqual([3, 5]);
  g.penalties[0].remaining = 0.2;
  runPenalties(g);
  expect(g.strength).toEqual([4, 5]);
  whistle(g, "Covered", { x: 69, y: 22 });
  expect(g.strength).toEqual([3, 4]);
  g.penalties[0].remaining = 0.2;
  runPenalties(g);
  expect(g.strength).toEqual([4, 4]);
  whistle(g, "Covered", { x: 69, y: 22 });
  expect(g.strength).toEqual([3, 3]);
});
it("keeps the playoff skater count and repeats tied overtime periods with no shootout", () => {
  const g = match();
  g.rules.playoff = true;
  g.period = 3;
  for (const n of [4, 5, 6]) {
    horn(g);
    while (g.phase === "intermission") step(g);
    expect(g.period).toEqual(n);
    expect(g.strength).toEqual([5, 5]);
    expect(g.clock).toEqual(g.rules.periodSeconds);
  }
  expect(g.attempts).toEqual([0, 0]);
});

it("keeps unplayed shootout rounds outside goaltender and player totals after a regulation tie", () => {
  const g = match("exact");
  g.period = 4;
  g.clock = 0;
  horn(g);
  const before = structuredClone(g.stats);
  while (g.phase === "shootout") step(g);
  expect(g.stats).toEqual(before);
  expect(g.goals).toHaveLength(0);
  expect(Math.abs(g.attempts[0] - g.attempts[1])).toBeLessThanOrEqual(1);
});
