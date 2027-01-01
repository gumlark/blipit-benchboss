import { expect, it } from "vitest";
import { frame, start } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { orient, strideState } from "./motion";
import { skating } from "./skate";
import { frameShot } from "./director";
const [away, home] = makeLeague();
const f = frame(start(away, home, "stride"));
function cruise(hz: number) {
  const actor = { ...f.players[0], slot: 2, i: 2, vx: 18, vy: 0, x: 0, y: 0, action: "glide" };
  const m = strideState(actor.i);
  const ahead = { ...f, puck: { ...f.puck, x: 28, y: 0, owner: -1 } };
  orient(m, actor, ahead, 0, true);
  const start = m.gait;
  let left = 0,
    right = 0;
  for (let i = 0; i < hz * 2; i++) {
    actor.vx = 18 - (i * 0.1) / hz;
    const aim = orient(m, actor, ahead, 1 / hz, false);
    const { body } = skating({
      t: m.gait,
      pace: m.speed / 21,
      drive: m.drive,
      yaw: m.yaw,
      edge: m.edge,
      aim,
      hand: "L",
      swing: 0,
      goalie: false,
      official: false,
      butterfly: 0,
      check: 0,
    });
    expect(Math.min(body.footL[1], body.footR[1])).toBeCloseTo(0.16, 5);
    left = Math.max(left, body.footL[1]);
    right = Math.max(right, body.footR[1]);
  }
  const pushes = (m.gait - start) / Math.PI / 2;
  expect(left).toBeGreaterThan(0.275);
  expect(right).toBeGreaterThan(0.275);
  expect(m.drive).toBeGreaterThan(0.65);
  for (let i = 1; i <= 4; i++) orient(m, { ...actor, vx: 18 - i * 4 }, ahead, 0.2, false);
  expect(m.drive).toBeLessThan(0.2);
  return pushes;
}
it("keeps alternating power strokes through small speed corrections and sets both blades to brake", () => {
  const hz60 = cruise(60);
  expect(hz60).toBeGreaterThan(2.3);
  expect(hz60).toBeLessThan(3.2);
  expect(cruise(15)).toBeCloseTo(hz60, 1);
  expect(cruise(5)).toBeCloseTo(hz60, 1);
});
it("makes the moving skater legible in the portrait Director view without changing Wide", () => {
  const shot = frameShot("Director", { ...f.puck, x: 0, y: 0, vx: 18, vy: 0, owner: 2 }, 0.8, 0);
  const distance = Math.hypot(...shot.eye.map((v, k) => v - shot.target[k]));
  const width = 2 * distance * 0.8 * Math.tan((shot.fov * Math.PI) / 360);
  expect(width).toBeGreaterThan(50);
  expect(width).toBeLessThan(60);
  expect(frameShot("Wide", f.puck, 0.8, 0).fov).toBeGreaterThan(shot.fov);
});

it("restores the same skating stance on a replay seek from either direction", () => {
  const skater = { ...f.players[0], i: 14, slot: 14, vx: 18, vy: 0, x: 12, y: 6, action: "glide" };
  const fresh = strideState(14),
    prev = { ...fresh, yaw: -2.14, backward: 1, gait: 137, edge: 0.44, speed: 28 };
  orient(fresh, skater, f, 0, true);
  orient(prev, skater, f, 0, true);
  expect(prev).toEqual(fresh);
});
