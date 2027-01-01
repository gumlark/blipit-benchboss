import { expect, it } from "vitest";
import type { Game, GameEvent } from "@blipit/engine";
import { createWriter, location } from "./writer";
import { analysis, calls, goalieCalls, surname } from "./lexicon";
import { draw, goal } from "../test/events";
import { foley } from "./arena";

// A writer reads names and event context. It never needs a live match.
function club(name: string) {
  return {
    name,
    players: Array.from({ length: 20 }, (_, i) => ({ name: name + " Skater" + i })),
  } satisfies {
    name: Game["teams"][number]["name"];
    players: Pick<Game["teams"][number]["players"][number], "name">[];
  };
}
const away = club("Snow"),
  home = club("Frost");
function fixture(): Game {
  const context: Pick<
    Game,
    "seed" | "goals" | "events" | "stats" | "active" | "strength" | "phase" | "shots" | "rules"
  > = {
    seed: "studio",
    goals: [],
    events: [{ ...draw, kind: "start", tick: 0, period: 1, clock: 1200 }],
    stats: [],
    active: [[], []],
    strength: [5, 5],
    phase: "faceoff",
    shots: [0, 0],
    rules: { version: 1, periodSeconds: 1200, otSeconds: 300, playoff: false },
  };
  const teams = [away, home] as Game["teams"];
  return { ...context, teams } as Game;
}
it("orients radio by period, uses the faceoff winner and event clock", () => {
  const game = fixture();
  const text = createWriter()(draw, game, "Radio")[0].parts.join(" ");
  expect(text).toContain(surname(away.players[3].name));
  expect(text).toContain(away.name);
  expect(text).toContain("right to left");
  expect(text).toContain("three minutes, thirty two seconds left.");
  expect(location({ ...draw, period: 3, y: 20, x: 44 })).toMatchObject({
    lane: "right",
    zone: "attack",
  });
  expect(location({ ...draw, y: 20, x: 44 })).toMatchObject({ lane: "left", zone: "defense" });
  expect(createWriter()(draw, game, "TV")[0].parts.join(" ")).not.toContain("seconds");
});
it("distinguishes a goalie rim from a skater dumping the puck in", () => {
  const writer = createWriter(),
    game = fixture();
  const rim: GameEvent = { ...draw, kind: "dump", player: 19, x: 97 };
  expect(goalieCalls.rim).toContain(writer(rim, game, "Radio")[0].parts[1]);
  expect(goalieCalls.bank).toContain(writer({ ...rim, x: 88 }, game, "TV")[0].parts[1]);
  expect(goalieCalls.outlet).toContain(
    writer({ ...rim, x: 86, kind: "pass" }, game, "TV")[0].parts[1],
  );
  expect(calls.dump).toContain(writer({ ...rim, x: -9, player: 4 }, game, "TV")[0].parts[1]);
});
it("uses the current goal and score, suppresses chatter at fast speed, rotates calls", () => {
  const game = fixture(),
    writer = createWriter();
  game.goals = [{ period: 2, clock: 212, type: "SH", player: 3, helpers: [] }];
  const spoken = writer(goal, game, "Radio");
  expect(spoken[0].parts.join(" ")).toMatch(/shorthanded|on the kill/);
  expect(spoken[0].parts.join(" ")).toContain("Visitors, two. Home team, one.");
  expect(spoken[1].speaker).toBe("color");
  expect(writer(draw, game, "Radio", true)).toEqual([]);
  expect(writer(goal, game, "TV", true)).toHaveLength(1);
  const rotation = new Set(
    Array.from({ length: calls.faceoff.length }, () => writer(draw, game, "TV")[0].parts[1]),
  );
  expect(rotation.size).toBe(calls.faceoff.length);
});
it("leaves the start to the opening draw", () => {
  const game = fixture(),
    writer = createWriter();
  const hello = writer(game.events[0], game, "Radio");
  expect(hello).toEqual([]);
  const opening = writer({ ...draw, period: 1, tick: 10, clock: 1200 }, game, "Radio");
  expect(opening[0].parts[0]).toBe(surname(away.players[3].name));
  expect(opening[0].parts.join(" ")).not.toContain("seconds");
});
it("calls a missed shot hitting the boards but never after a save or block", () => {
  const game = fixture(),
    writer = createWriter();
  const shot: GameEvent = { ...draw, kind: "shot" };
  const boards: GameEvent = { ...draw, kind: "boards", tick: 15 };
  writer(shot, game, "TV");
  const missed = writer(boards, game, "TV");
  expect(missed[0].parts).toHaveLength(1);
  expect(missed[0].continueAfter).toBe(surname(away.players[3].name));
  expect(calls.wide).toContain(missed[0].parts.at(-1));
  for (const kind of ["save", "block", "post"] as const) {
    writer(shot, game, "TV");
    writer({ ...draw, kind, tick: 14 }, game, "TV");
    expect(writer(boards, game, "TV")).toEqual([]);
  }
});
it("keeps the shooter in the result when the booth skipped the attempt", () => {
  const game = fixture();
  const writer = createWriter((lines) => lines[0]?.priority >= 3);
  expect(writer({ ...draw, kind: "shot" }, game, "Radio")).toHaveLength(0);
  const result = writer({ ...draw, tick: 14, kind: "boards" }, game, "Radio")[0];
  expect(result.parts[0]).toBe(surname(away.players[3].name));
  expect(result.continueAfter).toBeUndefined();
});
it.each(["TV", "Radio"] as const)("joins an accepted close shot and its result in %s", (mode) => {
  const game = fixture();
  const writer = createWriter();
  const shot: GameEvent = { ...draw, kind: "shot", tick: 20 };
  const name = surname(away.players[shot.player].name);
  writer(shot, game, mode);
  const [result] = writer(goal, game, mode);
  expect(result.afterClip?.fragment).toBe(name);
  expect(calls.goal).toContain(result.afterClip?.parts[0]);
  expect(result.afterClip?.parts).not.toContain(name);
  expect(result.parts[0]).toBe(name);
  for (const kind of ["save", "block", "post", "goal"] as const) {
    writer(shot, game, mode);
    const [other] = writer({ ...goal, kind, player: kind === "save" ? 38 : 4 }, game, mode);
    expect(other.afterClip?.fragment).toBe(name);
    expect(other.afterClip?.parts).toEqual(other.parts);
    if (kind !== "post")
      expect(other.parts[0]).toBe(
        surname((kind === "save" ? home.players[18] : away.players[4]).name),
      );
  }
});
it("keeps the complete goal call on an unplayed, stale, switched or winning shot", () => {
  const game = fixture();
  const shot: GameEvent = { ...draw, kind: "shot", tick: 20 };
  for (const reason of ["skipped", "stale", "switched", "winning"]) {
    const writer = createWriter((cues) => reason !== "skipped" || cues[0].priority >= 3);
    writer({ ...shot, tick: reason === "stale" ? 10 : 20 }, game, "TV");
    const [result] = writer(
      goal,
      reason === "winning" ? { ...game, phase: "final" } : game,
      reason === "switched" ? "Radio" : "TV",
    );
    expect(result.continueAfter).toBeUndefined();
    expect(result.afterClip).toBeUndefined();
    expect(result.parts[0]).toBe(surname(away.players[goal.player].name));
  }
});

it("returns to rink-specific analysis during sustained passing and retries rejected turns", () => {
  const game = fixture();
  let available = false;
  const writer = createWriter(() => available);
  const pass: GameEvent = { ...draw, kind: "pass", tick: 110, x: -60 };
  expect(writer(pass, game, "TV")).toHaveLength(0);
  available = true;
  const line = writer({ ...pass, tick: 115 }, game, "TV");
  expect(line[0].speaker).toBe("color");
  expect(analysis.attack).toContain(line[0].parts[0]);
  expect(writer({ ...pass, tick: 120 }, game, "TV").some((cue) => cue.speaker === "color")).toBe(
    false,
  );
});
it("produces non-silent, unclipped rink effects", () => {
  for (const effect of [
    "stick",
    "horn",
    "whistle",
    "post",
    "skate",
    "hit",
    "wall",
    "chime",
    "pad",
    "shot",
    "buzzer",
  ] as const) {
    const wave = foley(effect, 1);
    const peak = wave.reduce((p, s) => Math.max(p, Math.abs(s)), 0);
    expect(peak).toBeGreaterThan(0.1);
    expect(peak).toBeLessThan(1);
    expect(wave.at(-1)).toBeCloseTo(0);
  }
});

it.each([
  ["no goal - interference", "disallowed"],
  ["frozen", "freeze"],
  ["off-side", "offside"],
  ["icing", "icing"],
  ["high stick", "high"],
  ["hand pass", "hand"],
  ["interference", "interference"],
  ["over the glass", "out"],
  ["other", "whistle"],
] as const)("explains a %s whistle", (text, topic) => {
  const [lead] = createWriter()({ ...draw, kind: "whistle", text, tick: 110 }, fixture(), "TV");
  expect(calls[topic]).toContain(lead.parts[0]);
  if (topic === "disallowed") expect(calls.interference).toContain(lead.parts[1]);
});
it.each([
  ["10 min", "misconduct"],
  ["5 min", "major"],
  ["4 min", "double"],
  ["2 min", "minor"],
  ["infraction", "penalty"],
] as const)("names the %s penalty and cause", (text, topic) => {
  const game = fixture();
  game.strength = [4, 5];
  const [lead, color] = createWriter()(
    { ...draw, kind: "penalty", tick: 110, text: text + " hooking" },
    game,
    "Radio",
  );
  expect(calls[topic]).toContain(lead.parts[1]);
  expect(calls.hooking).toContain(lead.parts[2]);
  expect(analysis.advantage).toContain(color.parts[0]);
});
it.each([
  ["pull true", "pull"],
  ["timeout true", "timeout"],
  ["goalie 19", "goalie"],
  ["pull false", "goalie"],
  ["change lines", "coach"],
] as const)("calls a bench change for %s", (text, topic) => {
  const [lead] = createWriter()({ ...draw, kind: "coach", text }, fixture(), "Radio");
  expect(calls[topic]).toContain(lead.parts[1]);
});
it.each([
  ["final", [1, 0], "shutout"],
  ["final", [2, 1], "final"],
  ["intermission", [0, 0], "even"],
  ["intermission", [3, 1], "intermission"],
] as const)("describes the %s score %j", (kind, score, topic) => {
  const [, color, pa] = createWriter()({ ...draw, kind, score: [...score] }, fixture(), "Radio");
  expect(analysis[topic]).toContain(color.parts[0]);
  expect(pa.speaker).toBe("pa");
});
it.each([
  [true, 5, "playoff"],
  [false, 5, "sudden"],
  [false, 3, "overtime"],
] as const)(
  "matches playoff %s and %i skaters to the overtime call",
  (playoff, strength, topic) => {
    const game = fixture();
    game.rules.playoff = playoff;
    game.strength = [strength, strength];
    const [, color] = createWriter()({ ...draw, kind: "overtime" }, game, "Radio");
    expect(analysis[topic]).toContain(color.parts[0]);
  },
);
it("keeps penalty shot conversions for the goal call and distinguishes shootout outcomes", () => {
  const game = fixture();
  const writer = createWriter();
  expect(writer({ ...draw, kind: "penaltyShot", text: "scores!" }, game, "TV")).toEqual([]);
  for (const [text, topic] of [
    ["scores!", "scored"],
    ["saved", "miss"],
  ] as const)
    expect(calls[topic]).toContain(
      writer({ ...draw, kind: "shootout", text }, game, "TV")[0].parts[1],
    );
  expect(calls.shootout).toContain(
    writer({ ...draw, kind: "shootout", player: -1 }, game, "TV")[0].parts[0],
  );
});
it("suppresses commentary for duplicate stoppages and keeps the home PA in Off mode", () => {
  const game = fixture();
  const writer = createWriter();
  expect(writer({ ...draw, kind: "whistle", text: "Start of period" }, game, "TV")).toEqual([]);
  expect(writer({ ...draw, kind: "release", text: "first minor" }, game, "Radio")).toEqual([]);
  expect(writer({ ...goal, side: 1 }, game, "Off").map((line) => line.speaker)).toEqual(["pa"]);
  expect(writer(goal, game, "Off")).toEqual([]);
  expect(writer({ ...goal, side: 1 }, game, "Off", true)).toEqual([]);
});

it.each([
  [1, 0, 1, "first"],
  [2, 2, 2, "tie"],
  [4, 3, 2, "winner"],
] as const)("uses the period %i score for the scoring situation", (period, away, home, topic) => {
  const [lead] = createWriter()({ ...goal, period, score: [away, home] }, fixture(), "Radio");
  expect(calls[topic]).toContain(lead.parts[2]);
});
it("counts only earlier goals for a hat trick and recognizes a comeback", () => {
  const game = fixture();
  game.goals = [230, 212, 170].map((clock) => ({
    player: 3,
    period: 2,
    clock,
    helpers: [],
    type: "EV",
  }));
  const call = (clock: number) => createWriter()({ ...goal, clock }, game, "Radio");
  expect(analysis.second).toContain(call(212)[1].parts[0]);
  expect(analysis.hat).toContain(call(170)[1].parts[0]);
  game.goals = [];
  game.events.push({ ...goal, score: [0, 2], tick: 10 });
  const [, rally] = createWriter()({ ...goal, score: [2, 2] }, game, "TV");
  expect(analysis.rally).toContain(rally.parts[0]);
});
it("reads late whistles, an extended shift and a power play from event context", () => {
  const game = fixture();
  const [lead, comment] = createWriter()(
    { ...draw, score: [2, 1], period: 3, clock: 8, kind: "whistle", tick: 110 },
    game,
    "TV",
  );
  expect(calls.lastTen).toContain(lead.parts[1]);
  expect(analysis.late).toContain(comment.parts[0]);
  game.strength = [5, 4];
  const pass = { ...draw, kind: "pass", tick: 120 } as const;
  expect(analysis.advantage).toContain(createWriter()(pass, game, "Radio")[0].parts[0]);
  game.active[0] = [0];
  game.players = [{ slot: 0, shift: 305, energy: 0.2 }] as Game["players"];
  expect(analysis.tired).toContain(createWriter()(pass, game, "Radio")[0].parts[0]);
});

it("distinguishes special goals from ordinary leads and multi-goal wins", () => {
  const game = fixture();
  for (const [type, topic] of [
    ["PP", "power"],
    ["EN", "empty"],
    ["EV", "lead"],
  ] as const) {
    game.goals = [
      { type, player: goal.player, period: goal.period, clock: goal.clock, helpers: [] },
    ];
    expect(calls[topic]).toContain(createWriter()(goal, game, "TV")[0].parts[2]);
  }
  expect(analysis.goal).toContain(
    createWriter()({ ...goal, score: [4, 1] }, game, "Radio")[1].parts[0],
  );
});
it("distinguishes a pressure intermission, a fight and an equal-strength penalty", () => {
  const game = fixture();
  game.shots = [15, 5];
  const line = (kind: GameEvent["kind"], text = "") =>
    createWriter()({ ...draw, kind, tick: 105, text }, game, "TV");
  expect(analysis.pressure).toContain(line("intermission")[1].parts[0]);
  expect(analysis.fight).toContain(line("penalty", "Fighting")[1].parts[0]);
  const penalty = line("penalty", "2 min High sticking");
  expect(calls.high).toContain(penalty[0].parts[2]);
  expect(analysis.penalty).toContain(penalty[1].parts[0]);
  expect(calls.offside).toContain(line("whistle", "no goal")[0].parts[1]);
  expect(analysis.traffic).toContain(line("save", "through traffic")[1].parts[0]);
});
it("gives location, timing and keeper details when radio listeners cannot see the play", () => {
  const game = fixture();
  const line = (patch: Partial<GameEvent>) => createWriter()({ ...draw, ...patch }, game, "Radio");
  expect(line({ kind: "whistle", clock: 5 })[0].parts.join(" ")).toContain("five seconds left");
  expect(calls.close).toContain(line({ kind: "shot", x: 75 })[0].parts[1]);
  expect(calls.shot).toContain(line({ kind: "shot", x: 75, y: 14 })[0].parts[1]);
  expect(line({ kind: "takeaway", player: 38 })).toEqual([]);
  const bank = line({ kind: "dump", player: 38, x: 70, tick: 111 });
  expect(goalieCalls.bank).toContain(bank[0].parts[1]);
  expect(analysis.keeper).toContain(bank[1].parts[0]);
  for (const [x, topic] of [
    [0, "neutral"],
    [95, "behind"],
    [50, "defending"],
  ] as const)
    expect(analysis[topic]).toContain(line({ kind: "pass", x, tick: 110 })[0].parts[0]);
  const carry = line({ kind: "carry", side: 1, player: 21, x: 30, y: 14 })[0];
  expect(carry.parts[0]).toBe(home.name + ".");
  expect(carry.fallback).toEqual(expect.arrayContaining(calls.hosts));
  expect(calls.attack).toContain(carry.parts.at(-2));
  expect(calls.right).toContain(carry.parts.at(-1));
});
