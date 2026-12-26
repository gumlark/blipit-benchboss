import { expect, it } from "vitest";
import { makeLeague } from "@blipit/league";
import { box, coach, eventHash, frame, simulate, start, step } from "./index";

const [away, home] = makeLeague();
it("shows twelve actors at time zero without charging the opening shift", () => {
  const g = start(away, home, "winter0");
  const untouched = structuredClone(g);
  const still = frame(g);
  expect(still).toMatchObject({
    phase: "faceoff",
    wait: 10,
    tick: 0,
    clock: 1200,
    period: 1,
    event: "start",
    signal: "Opening draw",
    puck: { owner: -1, x: 0, y: 0 },
  });
  expect(still.players).toHaveLength(12);
  expect(new Set(still.players.map((p) => p.i)).size).toBe(12);
  expect(still.players.every((p) => p.action === "faceoff" && p.vx === 0 && p.vy === 0)).toBe(true);
  for (const side of [0, 1] as const) {
    const unit = still.players.filter((p) => p.side === side);
    expect(unit.map((p) => p.slot)).toEqual([0, 1, 2, 12, 13, g.teams[side].starter]);
    expect(unit.every((p) => (side === 0 ? p.x < 0 : p.x > 0))).toBe(true);
    expect(
      g.teams[side].players
        .slice(0, 20)
        .filter((p) => !unit.some((a) => g.teams[side].players[a.slot].id === p.id)),
    ).toHaveLength(14);
  }
  expect(g).toEqual(untouched);
  step(g);
  expect(frame(g).players).toEqual(still.players);
});

it("previews a coach's revised opening lineup without freezing a previous choice", () => {
  const g = start(away, home, "coach-opening", { managed: 1 });
  const first = frame(g);
  expect(coach(g, 1, { line: 3, pair: 1, goalie: 19 })).toBe(true);
  const original = structuredClone(g);
  const revised = frame(g);
  expect(first.players).not.toEqual(revised.players);
  expect(revised.players.filter((p) => p.side === 1).map((p) => p.i)).toEqual([
    29, 30, 31, 34, 35, 39,
  ]);
  expect(g).toEqual(original);
  step(g);
  expect(frame(g).players).toEqual(revised.players);
});

it("keeps preview mutations out of saved state and preserves seeded results", () => {
  const g = start(away, home, "repeated-reads", { periodSeconds: 15, otSeconds: 8 });
  const control = structuredClone(g);
  const opening = frame(g);
  opening.players[0].x = 600;
  opening.players.pop();
  opening.puck.owner = 7;
  const repeat = frame(g);
  expect(repeat.players).toHaveLength(12);
  expect(repeat.players[0].x).toBe(-2);
  expect(repeat.puck.owner).toBe(-1);
  expect(g).toEqual(control);
  simulate(g);
  simulate(control);
  expect(eventHash(g)).toBe(eventHash(control));
  expect(box(g)).toEqual(box(control));
});
it("leaves empty non-opening states empty", () => {
  const g = start(away, home, "break");
  g.tick = 1;
  expect(frame(g).players).toEqual([]);
  g.tick = 0;
  g.phase = "intermission";
  expect(frame(g).players).toEqual([]);
});
