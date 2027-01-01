import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import {
  start,
  assess,
  manpower,
  runPenalties,
  whistle,
  score,
  horn,
  shootout,
  type Game,
} from "./index";
import { lineUp, drop } from "./brains";
import { play, checkBlue } from "./play";

// Exercise a single ruling from the same opening draw without running the game loop.
const [a, b] = makeLeague("audit");
function match() {
  const g = start(a, b, "audit", { periodSeconds: 75, otSeconds: 15 });
  g.tick = g.wait;
  g.wait = 0;
  lineUp(g);
  drop(g);
  return g;
}
function release(g: Game) {
  g.puck.owner = -1;
  g.last = 0;
  g.flight = "shot";
  g.shotBy = 0;
  g.touches = [0, 1, 2, 1];
  Object.assign(g.puck, { x: 88.9, y: 0, z: 0, vx: 1, vy: 0, vz: 0 });
}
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
