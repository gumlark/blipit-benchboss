import { expect, it } from "vitest";
import { start, frame, step, assess, whistle, type Frame } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { coverage } from "./coverage";
import { hockeyCameras, penaltyEye } from "./director";

const teams = makeLeague("staff");
const cameras = hockeyCameras(teams);
const live = (f: Frame) => coverage(f, "Director", false, undefined, 30);
it("cuts to the newly penalized player before the next draw without taking a user's view", () => {
  const game = start(teams[0], teams[1], "call");
  while (game.phase !== "play") step(game);
  const skater = game.active[0][0];
  assess(game, skater, "Minor", "Tripping");
  whistle(game, "Tripping", { x: -69, y: 22 });
  for (let wait = 8; wait > 0; wait--) {
    const f = frame(game);
    expect(live(f)).toBe(wait > 4 ? "Penalty call" : "Draw");
    expect(coverage(f, "Director", true, undefined, 20)).toBe("Wide");
    expect(coverage(f, "Referee", false, undefined, 20)).toBe("Referee");
    if (wait > 4) {
      const target = cameras.shot(live(f), f, 0.7, 0).target;
      expect(target).toEqual([game.players[skater].x, 3, game.players[skater].y]);
    }
    step(game);
  }
  whistle(game, "Offside", { x: 20, y: 22 });
  expect(live(frame(game))).toBe("Director");
});
it("shows each coaching staff in the break while keeping the start and end wide", () => {
  const f = frame(start(teams[0], teams[1], "changes"));
  for (const period of [1, 2]) {
    const p = { ...f, phase: "intermission" as const, signal: "Intermission", period };
    expect(live({ ...p, wait: 35 })).toBe("Wide");
    expect(live({ ...p, wait: 7 })).toBe("Wide");
    for (let wait = 27; wait >= 8; wait--) {
      const snap = { ...p, wait };
      const station = live(snap);
      expect(station).toBe(period === 1 ? "Away bench" : "Home bench");
      expect(cameras.shot(station, snap, 1.7, 0).target[0]).toBe(period === 1 ? -19 : 19);
      expect(coverage(snap, "Free", false, undefined, 28)).toBe("Free");
      expect(coverage(snap, "Director", true, undefined, 28)).toBe("Wide");
    }
  }
});

it("finds a clear line past a foreground skater at a real delayed hooking call", () => {
  const [a, b] = makeLeague("approach");
  // The initial sight line passes within half a foot of the foreground skater.
  const game = start(a, b, "winter12");
  while (game.tick < 492) step(game);
  expect(game.events.at(-1)?.text).toContain("Hooking");
  const f = frame(game);
  const offender = f.players.find((p) => p.i === f.infraction)!;
  expect(offender.i).toBe(4);
  const eye = penaltyEye(f, offender);
  const dx = eye[0] - offender.x,
    dz = eye[2] - offender.y,
    len = Math.hypot(dx, dz);
  for (const p of f.players) {
    const x = p.x - offender.x,
      z = p.y - offender.y;
    const t = (x * dx + z * dz) / (len * len);
    if (t > 0 && t < 0.4) expect(Math.abs(x * dz - z * dx) / len).toBeGreaterThan(1.4);
  }
});
