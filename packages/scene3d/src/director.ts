import type { Frame, Actor, Puck } from "@blipit/engine";
import type { Team } from "@blipit/league";
import type { Vector3 } from "three";
import {
  lensForHeight as lens,
  type Vec3,
  type DirectorAdapter,
  type CameraShot,
} from "@blipit/sports-core/stage";
import { namedView, seatEye } from "./cameras";
import { limit } from "./skate";
import { exchange } from "./crew";

const mix = (x: number, y: number, f: number) => x + (y - x) * f;
/** Interpolate presentation only. Seek, a period change and the next faceoff are hard cuts. */
export function sample(before: Frame, after: Frame, t: number): Frame {
  if (
    before.tick === after.tick ||
    t >= 1 ||
    after.tick < before.tick ||
    after.tick - before.tick > 8 ||
    after.period !== before.period ||
    ["faceoff", "start"].includes(after.event)
  )
    return after;
  const players = after.players.map((a) => {
    const prev = before.players.find((b) => b.i === a.i);
    if (!prev || Math.hypot(prev.x - a.x, prev.y - a.y) > 32) return a;
    return {
      ...a,
      x: mix(prev.x, a.x, t),
      y: mix(prev.y, a.y, t),
      vx: mix(prev.vx, a.vx, t),
      vy: mix(prev.vy, a.vy, t),
    };
  });
  const p = after.puck,
    q = before.puck;
  return {
    ...after,
    players,
    puck: { ...p, x: mix(q.x, p.x, t), y: mix(q.y, p.y, t), z: mix(q.z, p.z, t) },
    tick: mix(before.tick, after.tick, t),
  };
}
/** Keep the action on one axis. Open up over center ice and push in at the dots. */
export function frameShot(camera: string, p: Puck, aspect: number, atNet: number): CameraShot {
  const leadX = limit(p.x + p.vx * 0.22, -91, 91);
  const leadZ = limit(p.y + p.vy * 0.13, -35, 35);
  const target: Vec3 = [leadX, 1.5, leadZ];
  const section = seatEye(camera);
  if (section)
    return {
      eye: [section.x, section.y, section.z],
      target: [p.x, 1, p.y],
      fov: 56,
    };
  if (camera === "Wide" || camera === "Overhead") {
    const overhead = camera === "Overhead";
    const eye: Vec3 = overhead ? [0, 151, 0.02] : [0, 69, 120];
    return {
      eye,
      target: [0, 0, overhead ? 0 : 6],
      fov: overhead ? lens(Math.max(99, 216 / aspect), 151) : lens(Math.max(84, 270 / aspect), 133),
    };
  }
  if (camera === "End zone")
    return { eye: [144, 53, 0], target: [39, 0, 0], fov: Math.max(62, lens(96 / aspect, 67)) };
  const eye: Vec3 = [leadX * (0.38 + 0.13 * atNet), 54 - atNet * 11, 86 - 17 * atNet];
  const dist = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]);
  const width = 100 - 45 * atNet;
  return { eye, target, fov: lens(Math.max(49 - 14 * atNet, width / Math.max(0.8, aspect)), dist) };
}
/** Track the threatened goal from above the hash marks. Keep the keeper
 * and both posts visible through a save, including a freeze or outlet. */
export function creaseShot(f: Frame, aspect: number): CameraShot {
  const puck = f.puck;
  const keeper = f.players.find((a) => a.i === (f.saveContact?.goalie ?? f.approach?.goalie));
  const sign = Math.sign(keeper?.x ?? puck.x + puck.vx * 0.12) || 1;
  const anchor = keeper ?? f.players.find((a) => a.slot >= 18 && a.x * sign > 52);
  const z = limit(anchor?.y ?? 0, -3, 3);
  const gap = Math.max(0, 80 - puck.x * sign);
  const open = keeper ? 0 : limit(gap / 20, 0, 1);
  const dx = 14 + open * 26;
  const eye: Vec3 = [sign * (84 - dx), 5.35 + 11 * open, -6.8 - 10 * open];
  const target: Vec3 = [sign * (84.5 - open * 12), 2.06, z * 0.84];
  const dist = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]);
  return {
    eye,
    target,
    fov: lens(Math.max(8.5 + open * 21, (14 + open * 33) / Math.max(0.55, aspect)), dist),
  };
}
export type Eyes = { center: Vector3; player: Actor };
/** Keep skating geometry, crease distance, player slots and fight direction here.
 * Shared stage code owns the choice, lens, interpolation and input lifecycle. */
export function hockeyCameras(teams: readonly Team[]): DirectorAdapter<Frame, number, Eyes> {
  const subjects = new Map<string, number | ((frame: Frame) => number)>();
  subjects.set("Referee", 40);
  for (const [side, team] of teams.entries()) {
    for (let slot = 0; slot < 20; slot++) subjects.set(namedView(team, slot), side * 20 + slot);
    subjects.set(
      side === 0 ? "Away goalie" : "Home goalie",
      (frame) =>
        frame.players.find((p) => p.side === side && p.slot >= 18)?.i ?? 20 * side + team.starter,
    );
  }
  return {
    automatic: "Director",
    fixed: new Set(["Wide", "Overhead", "End zone", "Crease"]),
    outside: new Set(["Free", "Wide", "Overhead"]),
    seats: { has: (name) => !!seatEye(name) },
    seatScreen(station, _frame, aspect) {
      const section = seatEye(station)!;
      const { x, y, z } = section;
      const target: Vec3 =
        Math.abs(x) > Math.abs(z) ? [Math.sign(x) * 12.25, 29, 0] : [0, 29, Math.sign(z) * 12.25];
      const distance = Math.hypot(x - target[0], y - target[1], z - target[2]);
      return {
        eye: [x, y, z],
        target,
        fov: lens(Math.max(20, 36 / Math.max(0.5, aspect)), distance),
      };
    },
    subjects,
    seatLabel:
      "Stands. Drag or use the arrow keys to turn. Pinch, scroll or press plus or minus to zoom. Press Home to follow the puck.",
    free: {
      name: "Free",
      home: { position: [-10, 36, 64], target: [0, 1, 0], fov: 48, radius: 112, floor: 2 },
    },
    emphasis: (frame) => limit((Math.abs(frame.puck.x) - 40) / 34, 0, 1),
    shot(station, frame, aspect, tight) {
      if (station === "Crease") return creaseShot(frame, aspect);
      const p = frame.puck;
      const view = frameShot(station, p, aspect, tight);
      view.tracking = { point: [p.x, 1, p.y], margin: [13, 4, 10] };
      return view;
    },
    follow(frame, _id, pov) {
      const { puck: p } = frame;
      const x = p.x - pov.center.x,
        z = p.y - pov.center.z;
      const distance = Math.hypot(x, z);
      // A puck carrier still needs to see the rush over the blade.
      const sight = Math.max(1, 5.5 / Math.max(0.05, distance));
      return {
        eye: [pov.center.x, pov.center.y, pov.center.z],
        target: [pov.center.x + x * sight, 0.8, pov.center.z + z * sight],
        near: 0.14,
        fov: limit(92 - distance * 0.43, 47, 82),
      };
    },
    insert(frame, aspect) {
      const duel = exchange(frame);
      if (!duel) return;
      const { center, t } = duel;
      const viewY = center.y > 14 ? -1 : 1;
      return {
        eye: [center.x - (center.x > 0 ? 1 : -1) * (13 - t), 12, center.y + viewY * (23 - t)],
        near: 0.4,
        fov: lens(Math.max(12, 23 / aspect), 26),
        target: [center.x, 3.2, center.y],
      };
    },
  };
}
