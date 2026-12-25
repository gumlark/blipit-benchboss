import { describe, expect, it } from "vitest";
import { boards, openSkating, release, shove, skateSpeed, skateToward, stepSkating, still } from "./motion";

describe("playback motion", () => {
  it("makes a heavier skater slower", () => {
    expect(skateSpeed(110)).toBeLessThan(skateSpeed(75));
  });

  it("kills a rush on the end boards", () => {
    const body = still(120, 0);
    body.vx = 40;
    boards(body);
    expect(body.x).toBe(100);
    expect(body.vx).toBeLessThan(0);
  });

  it("does not skate faster than the body allows", () => {
    const body = still(0, 0);
    for (let i = 0; i < 40; i++) skateToward(body, { x: 80, y: 0 }, 0.05, 20);
    expect(Math.hypot(body.vx, body.vy)).toBeLessThanOrEqual(20.01);
    expect(body.x).toBeLessThan(20 * 2 + 1);
    expect(body.x).toBeGreaterThan(10);
  });

  it("sends the puck toward a shot and shoves a body on a hit", () => {
    const state = openSkating();
    release(state.puck, { x: 70, y: 0 }, 60);
    expect(state.puck.vx).toBeGreaterThan(50);
    state.away[0]!.x = 8;
    const before = Math.hypot(state.away[0]!.vx, state.away[0]!.vy);
    shove(state.away[0]!, { x: 0, y: 0 }, 24);
    expect(Math.hypot(state.away[0]!.vx, state.away[0]!.vy)).toBeGreaterThan(before);
    expect(state.away[0]!.vx).toBeGreaterThan(0);
  });

  it("is the same step twice", () => {
    const drive = {
      puck: { x: 40, y: 10 },
      home: Array.from({ length: 6 }, () => ({ x: 10, y: 0 })),
      away: Array.from({ length: 6 }, () => ({ x: -10, y: 0 })),
      officials: Array.from({ length: 4 }, () => ({ x: 0, y: 20 })),
      speed: 29,
    };
    const a = openSkating();
    const b = openSkating();
    stepSkating(a, drive, 0.05);
    stepSkating(b, drive, 0.05);
    expect(a.puck).toEqual(b.puck);
    expect(a.home[0]).toEqual(b.home[0]);
  });
});
