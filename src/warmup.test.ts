import { it, expect } from "vitest";
import { makeLeague } from "@blipit/league";
import { start, frame } from "@blipit/engine";
import { eligible, introPoint, warmupFrame, introShot, keeper } from "./warmup";

const [a, b] = makeLeague("rink");
const game = start(a, b, "opening");
it("only introduces new broadcast games", () => {
  for (const view of ["3D", "Radio"]) {
    expect(eligible(game, view, "Realistic")).toBe(true);
    expect(eligible({ ...game, tick: 1 }, view, "Realistic")).toBe(false);
    expect(eligible({ ...game, prompt: "Match lines" }, view, "Normal")).toBe(false);
    expect(eligible(game, view, "Instant")).toBe(false);
  }
  expect(eligible(game, "Classic", "Normal")).toBe(false);
});
it.each([
  ["real", 208],
  ["brief", 111],
  ["quick", 35],
] as const)("runs the %s introduction without advancing the game", (pace, n) => {
  const copy = structuredClone(game);
  const base = frame(game);
  const visited = new Set<string>();
  let closest = Infinity,
    far = 0;
  for (let i = 0; i < n; i++) {
    const { step, fraction } = introPoint(i, pace)!;
    const warm = warmupFrame(base, i, false);
    expect(warm.clock).toBe(base.clock);
    const shot = introShot(warm, step, fraction)!;
    expect(shot.eye.every(Number.isFinite)).toBe(true);
    visited.add(shot.cut);
    for (const p of warm.players) {
      if (!keeper(p)) far = Math.max(far, Math.hypot(p.vx, p.vy));
      for (const q of warm.players)
        if (p.i !== q.i) closest = Math.min(closest, Math.hypot(p.x - q.x, p.y - q.y));
    }
  }
  expect(visited.size).toBe(14);
  expect(far).toBeLessThan(17);
  expect(closest).toBeGreaterThan(9);
  expect(introPoint(n, pace)).toBeUndefined();
  expect(warmupFrame(base, 4, true)).toBe(base);
  expect(game).toEqual(copy);
});
