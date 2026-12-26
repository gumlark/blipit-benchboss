import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  assess,
  coach,
  frame,
  horn,
  manpower,
  runPenalties,
  score,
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
import { play, checkBlue } from "./play";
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
it("credits a banked clearance that reaches the other goal to the goalie who released it", () => {
  const g = match();
  release(g);
  g.last = 18;
  g.shotBy = -1;
  g.touches = [18];
  g.puck.vx = 10;
  g.flight = "dump";
  g.icing = 0;
  play(g);
  expect(g.shots[0]).toBe(1);
  expect(g.stats[18].shots).toBe(1);
  expect(g.stats[38].against).toBe(1);
  expect(g.stats[38].saves + g.stats[18].goals).toBe(1);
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
it("credits a conceded goal to the active keeper even if caught far from the crease", () => {
  const g = match();
  release(g);
  Object.assign(g.players[38], { x: 40, y: -26 });
  g.puck.vx = 4;
  play(g);
  expect(g.score).toEqual([1, 0]);
  expect(g.goals[0].type).toBe("EV");
  expect(g.stats[38].against).toBe(1);
  expect(g.stats[38].saves).toBe(0);
});
it("deflects a shot off the post and a loose puck off the boards", () => {
  const g = match();
  release(g);
  Object.assign(g.puck, { y: 3, vx: 3 });
  play(g);
  expect(g.puck.vx).toBeLessThan(0);
  expect(g.shots).toEqual([0, 0]);
  expect(g.events.at(-1)?.kind).toBe("post");
  Object.assign(g.puck, { x: 5, y: 42, z: 0, vx: 0, vy: 13 });
  g.flight = "loose";
  play(g);
  expect(g.puck.vy).toBeLessThan(0);
  expect(g.puck.y).toBeLessThan(42.5);
});
it("allows tag-ups and rejects delayed offside goals", () => {
  const g = match();
  release(g);
  g.players[1].x = 34;
  checkBlue(g, 24);
  expect(g.offside).toBe(0);
  g.players[1].x = 21;
  checkBlue(g, 70);
  expect(g.offside).toBe(-1);
  g.players[1].x = 36;
  checkBlue(g, 24);
  g.puck.vx = 3;
  play(g);
  expect(g.stoppage).toMatch(/offside/i);
  expect(g.shots).toEqual([0, 0]);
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
it("starts queued penalties on the following tick and returns OT strength only at a whistle", () => {
  const g = match();
  assess(g, 2, "Minor", "Trip");
  assess(g, 3, "Major", "Board");
  assess(g, 4, "Minor", "Hold");
  g.penalties[0].remaining = 0.2;
  runPenalties(g);
  expect(g.penalties[1]).toMatchObject({ remaining: 120, queued: false });
  g.period = 4;
  manpower(g, true);
  expect(g.strength).toEqual([3, 5]);
  g.penalties[1].remaining = 0.2;
  runPenalties(g);
  expect(g.strength).toEqual([4, 5]);
  whistle(g, "covered", { x: 69, y: 22 });
  expect(g.strength).toEqual([3, 4]);
});
it("washes only one delayed minor and leaves existing short-handed penalties intact", () => {
  const g = match();
  g.delayed = {
    i: 21,
    kind: "Double",
    reason: "High stick",
    side: 1,
    remaining: 0,
    queued: false,
    offset: false,
  };
  score(g, 0);
  expect(g.penalties).toEqual([expect.objectContaining({ i: 21, kind: "Minor", remaining: 120 })]);
  score(g, 20);
  expect(g.stats[20].sh).toBe(1);
  expect(g.penalties).toHaveLength(1);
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

it("allows a time penalty in the shootout and excludes only serving misconducts and ejections", () => {
  const g = match();
  g.period = 4;
  g.coaches[0].order = [0, 1, 2, 3, 4];
  g.ejected.push(0);
  assess(g, 1, "Misconduct", "Unsportsmanlike conduct");
  assess(g, 2, "Minor", "Holding");
  horn(g);
  shootout(g);
  expect(g.events.filter((e) => e.kind === "shootout" && e.player >= 0).at(-1)?.player).toBe(2);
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

it("uses the release point for a defensive-zone puck over the glass even beyond center", () => {
  for (const x of [-31, -10]) {
    const g = match();
    release(g);
    g.flight = "dump";
    g.shotBy = -1;
    g.releasePoint = { x, y: 0 };
    g.icing = -1;
    Object.assign(g.puck, { x: 10, y: 42, z: 11, vx: 0, vy: 12, vz: 0 });
    play(g);
    expect(g.stoppage).toContain("Puck over the glass");
    expect(g.penalties).toHaveLength(x === -31 ? 1 : 0);
  }
});
it("withholds a regular-overtime point only after actual goalie removal with no delayed exception", () => {
  for (const mode of ["on the way", "removed", "delayed"]) {
    const g = match();
    g.period = 4;
    while (g.periods.length < 4) g.periods.push([0, 0]);
    g.coaches[1].pull = true;
    if (mode !== "on the way") g.active[1] = g.active[1].filter((i) => i % 20 < 18);
    if (mode === "delayed")
      g.delayed = {
        i: 0,
        side: 0,
        reason: "Hooking",
        kind: "Minor",
        remaining: 0,
        queued: false,
        offset: false,
      };
    score(g, 0);
    expect(g.forfeit).toBe(mode === "removed" ? 1 : -1);
    expect(g.phase).toBe("final");
  }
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
