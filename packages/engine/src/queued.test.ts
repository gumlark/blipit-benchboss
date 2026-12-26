import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  assess,
  count,
  frame,
  horn,
  manpower,
  powerGoal,
  runPenalties,
  score,
  start,
  step,
  whistle,
  type Game,
} from "./index";
import { units } from "./brains";

const [a, b] = makeLeague("box");
function game() {
  const g = start(a, b, "queue");
  while (g.phase !== "play") step(g);
  g.puck.owner = 20;
  return g;
}
function assign(g: Game, ids: number[]) {
  for (const i of ids) {
    g.tick++;
    assess(g, i, "Minor", "Tripping");
  }
  units(g, 0, true);
  units(g, 1, true);
}
const timer = (g: Game, i: number) => g.penalties.find((p) => p.i === i)!;
const waiting = (g: Game) => g.penalties.filter((p) => p.waiting).map((p) => p.i);
const returns = (g: Game) =>
  g.events
    .filter((e) => e.kind === "release" && e.text.includes("leaves the box"))
    .map((e) => e.player);
function expire(g: Game, ...ids: number[]) {
  for (const i of ids) timer(g, i).remaining = 0.2;
  g.tick++;
  runPenalties(g);
  units(g, 0);
  units(g, 1);
}
it("holds the first skater through a queued clock and brings them back through the gate before the next expiry", () => {
  const g = game();
  assign(g, [0, 1, 2]);
  expire(g, 0);
  expect(count(g, 0)).toBe(2);
  expect(g.strength).toEqual([3, 5]);
  expect(timer(g, 2)).toMatchObject({ queued: false, remaining: 120 });
  expect(timer(g, 0)).toMatchObject({ waiting: true, offset: true, remaining: 0 });
  expect(frame(g).penalized).toContain(0);
  expect(g.active[0]).not.toContain(0);
  expect(returns(g)).toEqual([]);
  const copy: Game = JSON.parse(JSON.stringify(g));
  expire(g, 1);
  expire(copy, 1);
  expect(copy).toEqual(g);
  expect(g.strength).toEqual([4, 5]);
  expect(g.active[0]).toContain(0);
  expect(g.players[0]).toMatchObject({ x: -7, y: 40 });
  expect(waiting(g)).toEqual([1]);
  expect(returns(g)).toEqual([0]);
  expire(g, 2);
  expect(g.strength).toEqual([5, 5]);
  expect(returns(g)).toEqual([0, 1]);
  expect(waiting(g)).toEqual([2]);
  whistle(g, "Covered", { x: 69, y: 22 });
  expect(g.penalties).toEqual([]);
});
it("releases all expired players on the next whistle while unexpired clocks continue", () => {
  const g = game();
  assign(g, [0, 1, 2, 12]);
  expire(g, 1, 0);
  expect(waiting(g)).toEqual([0, 1]);
  expect(returns(g)).toEqual([]);
  expect(g.strength).toEqual([3, 5]);
  expect(timer(g, 2).remaining).toBe(120);
  expect(timer(g, 12).remaining).toBe(120);
  whistle(g, "Offside", { x: 20, y: 22 });
  expect(g.penalties.map((p) => p.i)).toEqual([2, 12]);
  expect(g.strength).toEqual([3, 5]);
  expect(frame(g).penalized).toEqual([2, 12]);
});
it("uses the order of expiry separately on each side, preserving simultaneous clock activation", () => {
  const g = game();
  assign(g, [0, 1, 2, 20, 21, 22]);
  expire(g, 1, 20);
  expect(waiting(g)).toEqual([1, 20]);
  expect(returns(g)).toEqual([]);
  expire(g, 21);
  expect(returns(g)).toEqual([20]);
  expect(g.strength).toEqual([3, 4]);
  expire(g, 0);
  expect(returns(g)).toEqual([20, 1]);
  expect(g.strength).toEqual([4, 4]);
  expect(waiting(g)).toEqual([21, 0]);
  expire(g, 2, 22);
  expect(g.active[0]).toContain(0);
  expect(g.active[1]).toContain(21);
  expect(waiting(g)).toEqual([2, 22]);
  expect(g.strength).toEqual([5, 5]);
  horn(g);
  expect(g.penalties).toEqual([]);
});
it("starts the minor before a simultaneous major when the other clock was occupied at that stoppage", () => {
  for (const reverse of [true, false]) {
    const g = game();
    assess(g, 0, "Minor", "Hooking");
    g.tick++;
    const first = () => assess(g, 1, "Major", "Boarding");
    const second = () => assess(g, 2, "Minor", "Holding");
    if (reverse) {
      second();
      first();
    } else {
      first();
      second();
    }
    expect(timer(g, 1).queued).toBe(true);
    expect(timer(g, 2).queued).toBe(false);
    expire(g, 0);
    expect(timer(g, 1)).toMatchObject({ queued: false, remaining: 300 });
    expect(waiting(g)).toEqual([0]);
  }
});
it("prevents an expired clock from ending the wrong penalty on a power-play goal", () => {
  const g = game();
  assign(g, [0, 1, 2]);
  expire(g, 0);
  timer(g, 1).remaining = 77;
  timer(g, 2).remaining = 40;
  score(g, 20);
  expect(g.penalties.map((p) => p.i)).toEqual([1]);
  expect(g.strength).toEqual([4, 5]);
  expect(powerGoal(g, 0)).toBe(false);
  expect(g.stats[20].pp).toBe(1);
  expect(g.stats[0].pim).toBe(2);
});
it("does not turn an offsetting major, misconduct or ejection into a returnable skater", () => {
  const g = game();
  assign(g, [0, 1, 2]);
  assess(g, 0, "Misconduct", "Unsportsmanlike conduct");
  assess(g, 3, "Major", "Fighting", true);
  g.ejected.push(1);
  timer(g, 3).remaining = 0.2;
  expire(g, 0);
  expect(waiting(g)).toEqual([]);
  expect(timer(g, 3).remaining).toBe(0);
  expect(timer(g, 0).remaining).toBe(600);
  expire(g, 1);
  expect(returns(g)).toEqual([]);
  expect(g.active[0]).toHaveLength(5);
  expect(g.active[0].filter((i) => [0, 1, 2, 3].includes(i))).toEqual([]);
  expire(g, 2);
  expect(returns(g)).toEqual([2]);
  expect(frame(g).penalized).toContain(3);
});
it("respects the extra player until a regular-overtime whistle restores three-on-three", () => {
  const g = game();
  g.period = 4;
  manpower(g, true);
  assign(g, [0, 1, 2]);
  expect(g.strength).toEqual([3, 5]);
  expire(g, 0);
  expect(g.strength).toEqual([3, 5]);
  expect(returns(g)).toEqual([]);
  expire(g, 1);
  expect(g.strength).toEqual([4, 5]);
  expect(returns(g)).toEqual([0]);
  expire(g, 2);
  expect(g.strength).toEqual([5, 5]);
  expect(returns(g)).toEqual([0, 1]);
  whistle(g, "Covered", { x: -69, y: 22 });
  expect(g.strength).toEqual([3, 3]);
  expect(g.penalties).toEqual([]);
});

it("prioritizes the simultaneous minor even when both new penalties initially wait", () => {
  const g = game();
  assign(g, [0, 1]);
  g.tick++;
  assess(g, 2, "Major", "Elbowing");
  assess(g, 12, "Minor", "Tripping");
  expect(timer(g, 12).queued).toBe(true);
  expire(g, 0);
  expect(timer(g, 12)).toMatchObject({ remaining: 120, queued: false });
  expect(timer(g, 2).queued).toBe(true);
  expire(g, 1);
  expect(timer(g, 2)).toMatchObject({ remaining: 300, queued: false });
  expect(waiting(g)).toEqual([0, 1]);
});
it("keeps a double minor running after a goal without freeing a clock for the queued player", () => {
  const g = game();
  assess(g, 0, "Double", "High sticking");
  assess(g, 1, "Major", "Boarding");
  g.tick++;
  assess(g, 2, "Minor", "Holding");
  score(g, 20);
  expect(timer(g, 0).remaining).toEqual(120);
  expect(timer(g, 2)).toMatchObject({ queued: true, remaining: 120 });
  expect(g.strength).toEqual([3, 5]);
  expect(waiting(g)).toEqual([]);
});
