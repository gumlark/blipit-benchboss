import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { start, info } from "./base";
import { lineUp, drop, lane, skate } from "./brains";
import { keeperCanTrap, outlet, retrieval, saveResponse } from "./goalie";

// Build the post-draw state directly. start clones both clubs before any edits.
const [a, b] = makeLeague("crease", 2);
a.starter = 18;
function crease() {
  const g = start(a, b, "crease");
  g.tick = g.wait;
  g.wait = 0;
  lineUp(g);
  drop(g);
  const keeper = g.players[18];
  Object.assign(keeper, { x: -86, y: 0, vx: 0, vy: 0, next: 0 });
  const player = info(g, 18);
  Object.assign(g.puck, { x: -96, y: 7, vx: 0, vy: 0, z: 0, vz: 0, owner: -1 });
  g.flight = "loose";
  g.last = 20;
  return { g, keeper, player };
}

it("uses the incoming contact for catches even if projected goal-line y crosses the body", () => {
  const { g, keeper, player } = crease();
  player.hand = "R";
  const rebounds = (y: number) => {
    let count = 0;
    for (g.tick = 1; g.tick <= 200; g.tick++) {
      Object.assign(g.puck, { x: -89.125, y: -y, z: 0.35 });
      const touch = { x: -85.5, y, z: 2.1 };
      if (saveResponse(g, keeper, false, touch) === "rebound") {
        count++;
        expect(g.puck).toMatchObject(touch);
        expect(g.puck.vy * y).toBeGreaterThan(0);
      }
      expect(keeper.trace).toContain(y > 0 ? "glove" : "blocker");
    }
    return count;
  };
  expect(rebounds(1.6)).toBeLessThan(rebounds(-1.6));
});

it("declines a contested puck, an icing, a shot, an illegal corner and a touch through the mesh", () => {
  const { g, keeper } = crease();
  Object.assign(g.players[20], { x: -95, y: 7 });
  expect(retrieval(g, keeper, 0.8)).toBeUndefined();
  Object.assign(g.players[20], { x: 0, y: 0 });
  Object.assign(keeper, { x: -95, y: 7, intent: "collect puck" });
  expect(keeperCanTrap(g, keeper)).toBe(true);
  g.icing = 1;
  expect(keeperCanTrap(g, keeper)).toBe(false);
  expect(retrieval(g, keeper, 0.8)).toBeUndefined();
  g.icing = -1;
  g.flight = "shot";
  expect(keeperCanTrap(g, keeper)).toBe(false);
  g.flight = "loose";
  g.puck.y = 13;
  keeper.y = 13;
  expect(keeperCanTrap(g, keeper)).toBe(false);
  Object.assign(keeper, { x: -87.7, y: 1 });
  Object.assign(g.puck, { x: -89.5, y: 2 });
  expect(keeperCanTrap(g, keeper)).toBe(false);
});

it("takes a short breakout, stretches to a wing, and banks a puck with no safe outlet", () => {
  const { g, keeper, player } = crease();
  Object.assign(player, { hand: "L", passing: 90 });
  Object.assign(g.puck, { owner: 18, x: -85, y: 0 });
  g.held = 3;
  for (const i of g.active[0])
    if (i !== 18) Object.assign(g.players[i], { x: 0, y: 0, vx: 0, vy: 0 });
  for (const i of g.active[1]) Object.assign(g.players[i], { x: 28, y: 0 });
  Object.assign(g.players[12], { x: -69, y: 7 });
  Object.assign(g.players[0], { x: -17, y: 10 });
  const first = outlet(g, keeper, lane)!;
  expect(first.receiver).toBe(12);
  expect(keeper.trace).toContain("short outlet");
  player.passing = 32;
  expect(outlet(g, keeper, lane)!.speed).toBeLessThan(first.speed);
  g.coaches[0].breakout = "Stretch";
  expect(outlet(g, keeper, lane)!.receiver).toBe(0);
  expect(keeper.trace).toContain("stretch outlet");
  Object.assign(g.puck, { x: -96, y: -6 });
  expect(outlet(g, keeper, lane)!.receiver).toBe(-1);
  expect(keeper.trace).toContain("rim");
});

it("reads traffic and glove side, controlling more rebounds with better defense", () => {
  const run = (defense: number, hand: "L" | "R", crowded: boolean, screen: boolean) => {
    const { g, keeper, player } = crease();
    Object.assign(player, { hand, defense });
    if (crowded) Object.assign(g.players[20], { x: -81, y: 1 });
    const tally = { freeze: 0, outlet: 0, rebound: 0 };
    for (let i = 0; i < 120; i++) {
      g.tick = 40 + i;
      Object.assign(g.puck, { x: -89, y: 1.8 });
      tally[saveResponse(g, keeper, screen)]++;
    }
    return tally;
  };
  const high = run(90, "R", false, false);
  expect(high.outlet).toBeGreaterThan(0);
  expect(run(90, "R", true, false).outlet).toBe(0);
  expect(run(90, "R", false, true).rebound).toBeGreaterThan(high.rebound);
  expect(run(32, "R", false, false).rebound).toBeGreaterThan(high.rebound);
  expect(run(90, "L", false, false).rebound).toBeGreaterThan(high.rebound);
});

it("applies edge skill and stamina to goalie movement", () => {
  const move = (skill: number) => {
    const { g, keeper, player } = crease();
    player.skating = skill;
    player.stamina = skill;
    keeper.target = { x: -86, y: 5.8 };
    keeper.next = g.tick + 3;
    skate(g);
    return keeper;
  };
  const high = move(90),
    low = move(32);
  expect(high.vy).toBeGreaterThan(low.vy);
  expect(high.energy).toBeGreaterThan(low.energy);
});
