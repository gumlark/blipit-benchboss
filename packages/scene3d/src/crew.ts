import type { Actor, Frame } from "@blipit/engine";
import { limit } from "./skate";
import { dropOfficial, officialHeight, drawPosition } from "./puckDrop";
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
  const dropping = faceoff && dropOfficial(f.puck.x) === j;
  const placement = drawPosition(f, j);
  const x = dropping
    ? placement.x
    : line
      ? dir * 25 + limit((f.puck.x - dir * 25) * 0.18, -8, 8)
      : limit(f.puck.x * 0.64 + dir * 36, -88, 88);
  const y = dropping
    ? placement.y
    : line
      ? -dir * 36
      : dir * (31 - Math.max(0, Math.abs(x) - 64) * 0.42);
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
    x: (side ? 1 : -1) * (7.91 + 2.12 * (order % 5)),
    y: 47.3 - Math.floor(order / 5) * 2.36,
    vx: 0,
    vy: 0,
  };
}

// Officials keep a stable identity through a change of ends or a substitution.
// Do not inherit the selected club's equipment from a skater in slot zero.
export function officialPerson(i: number, base: import("@blipit/league").Player) {
  const n = i - 40;
  return {
    ...base,
    id: "official-" + i,
    name: ["M. Ellis", "C. Morgan", "A. Ross", "D. Doyle"][n],
    number: [17, 28, 63, 95][n],
    face: [24, 12, 20, 16][n],
    skin: ["#dcad86", "#87583e", "#ebbd98", "#c98c63"][n],
    hair: ["#382b22", "#231e1a", "#895f36", "#29211f"][n],
    build: [3, 2, 3, 2][n],
    height: officialHeight[n],
    muscle: 3,
    helmet: undefined,
    gloves: undefined,
    skateLaces: undefined,
    pads: undefined,
    stick: undefined,
  };
}

/** The assignment is a destination, never the position itself. The trail
 * official can be several metres behind a fast pass or a zone exit. */
export function followOfficial(
  crew: Map<number, Actor>,
  f: Frame,
  i: number,
  dt: number,
  jump: boolean,
  duel?: ReturnType<typeof exchange>,
) {
  const goal = official(f, i, duel);
  const last = crew.get(i);
  const dropping =
    f.players.some((p) => p.action === "faceoff") &&
    Math.hypot(goal.x - f.puck.x, goal.y - f.puck.y) < 4;
  if (!last || jump || dropping) {
    const at = { ...goal, vx: 0, vy: 0 };
    crew.set(i, at);
    return at;
  }
  if (dt <= 0) return last;
  let tx = goal.x,
    ty = goal.y;
  for (const a of f.players) {
    const dx = last.x - a.x - 0.19 * a.vx,
      dy = last.y - a.y - 0.19 * a.vy;
    const gap = Math.hypot(dx, dy);
    if (gap < 6.5 && gap > 0.01) {
      const avoid = ((6.5 - gap) * 2.1) / gap;
      tx += dx * avoid;
      ty += dy * avoid;
    }
  }
  const dx = tx - last.x,
    dy = ty - last.y;
  const urgency = duel ? 27 : 22;
  const bias = Math.min(2.9, urgency / Math.max(0.001, Math.hypot(dx, dy)));
  const ax = dx * bias - last.vx,
    ay = dy * bias - last.vy;
  const impulse = Math.min(1, (dt * 34) / Math.max(0.001, Math.hypot(ax, ay)));
  const vx = last.vx + ax * impulse,
    vy = last.vy + ay * impulse;
  const at = {
    ...goal,
    vx,
    vy,
    x: limit(last.x + vx * dt, -90, 90),
    y: limit(last.y + vy * dt, -39, 39),
  };
  crew.set(i, at);
  return at;
}
