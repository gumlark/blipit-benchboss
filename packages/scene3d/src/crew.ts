import type { Actor, Frame } from "@blipit/engine";
import { limit } from "./skate";
const smooth = (v: number) => v * v * (3 - 2 * v);

export function exchange(frame: Frame) {
  const duel = frame.fight;
  if (!duel) return;
  const a = frame.players.find((p) => p.i === duel.a),
    b = frame.players.find((p) => p.i === duel.b);
  if (!a || !b || frame.tick >= duel.until) return;
  const t = limit(4 - (duel.until - frame.tick) / 5, 0, 4);
  const center = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const turn = 0.19 * Math.sin(t * 2.72);
  const yaw = Math.atan2(b.x - a.x, b.y - a.y) + turn;
  const separation = 1.53 + 0.22 * Math.sin(5.7 * t) + 0.46 * smooth(limit(t - 3, 0, 1));
  const resolve = (i: number) => {
    const k = i === duel.a ? -1 : 1;
    return {
      ...(k === -1 ? a : b),
      x: center.x + k * Math.sin(yaw) * separation,
      y: center.y + k * Math.cos(yaw) * separation,
      vx: 0,
      vy: 0,
      action: "fight",
    };
  };
  return { a: resolve(duel.a), b: resolve(duel.b), yaw, t, center, turn, separation };
}
export function official(f: Frame, j: number, duel?: ReturnType<typeof exchange>): Actor {
  const dir = j % 2 === 0 ? 1 : -1;
  const line = j >= 42;
  const faceoff = f.players.some((p) => p.action === "faceoff");
  const dropping = faceoff && (f.puck.x === 0 ? 40 : 42) === j;
  const x = dropping ? f.puck.x : line ? dir * 25 : limit(f.puck.x * 0.54 + dir * 36, -80, 80);
  const y = dropping ? f.puck.y - 3 : (line ? -dir : dir) * 32;
  const base = {
    i: j,
    x,
    y,
    vx: f.puck.vx * 0.5,
    vy: 0,
    side: 0 as const,
    slot: 0,
    action: "official",
  };
  if (!duel) return base;
  const reach = smooth(limit((duel.t - (line ? 0.34 : 0.9)) / (line ? 2.76 : 2.1), 0, 1));
  const r = (line ? 3.5 : 12) * dir;
  const yaw = duel.yaw + (line ? Math.PI / 2 : 0.48);
  const tx = limit(duel.center.x + r * Math.sin(yaw), -93, 93);
  const ty = limit(duel.center.y + r * Math.cos(yaw), -38, 38);
  return {
    ...base,
    x: x + (tx - x) * reach,
    y: y + (ty - y) * reach,
    vx: Math.sin(reach * Math.PI) * 20,
  };
}
export function called(f: Frame, i: number) {
  const s = f.signal || "";
  if (i < 40 || !s) return "";
  const sign = f.puck.x >= 0 ? 1 : -1;
  if (/Possible icing|^Icing/.test(s)) return i === (sign > 0 ? 43 : 42) ? s : "";
  if (/offside/i.test(s)) return i === (sign > 0 ? 42 : 43) ? s : "";
  if (f.fight) return i >= 42 ? s : "";
  return i === (sign > 0 ? 40 : 41) ? s : "";
}
export function penaltyBox(f: Frame, i: number) {
  if (!f.penalized?.includes(i) || f.ejected?.includes(i)) return;
  const order = [...new Set(f.penalized)]
    .filter((j) => !f.ejected?.includes(j) && i < 20 === j < 20)
    .indexOf(i);
  const side = i < 20 ? 0 : 1;
  return {
    i,
    side: side as 0 | 1,
    slot: i % 20,
    action: "bench",
    x: (side ? 1 : -1) * (8.75 + 3.15 * (order % 3)),
    y: 44.58 + Math.floor(order / 3) * 2.36,
    vx: 0,
    vy: 0,
  };
}
