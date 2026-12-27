import type { Frame, Actor, Puck } from "@blipit/engine";
import type { Team } from "@blipit/league";
import type { Vector3 } from "three";
import {
  lensForHeight as lens,
  type Vec3,
  type DirectorAdapter,
  type CameraShot,
} from "@blipit/sports-core/stage";
import { actorView, seatEye } from "./cameras";
import { limit } from "./skate";
import { resetShot } from "./coverage";
import { exchange } from "./crew";

const mix = (x: number, y: number, f: number) => x + (y - x) * f;
/** Interpolate presentation only. Seek, a period change and the next faceoff are hard cuts. */
export function sample(before: Frame, after: Frame, t: number): Frame {
  if (
    before.tick === after.tick ||
    t >= 1 ||
    resetShot(before, after) ||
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
export function frameShot(
  camera: string,
  p: Puck,
  aspect: number,
  atNet: number,
  end?: number,
): CameraShot {
  const leadX = limit(p.x + p.vx * 0.22, -91, 91);
  const leadZ = limit(p.y + p.vy * 0.13, -35, 35);
  const target: Vec3 = [leadX, Math.max(1.5, p.z * 0.85), leadZ];
  const section = seatEye(camera);
  if (section)
    return {
      eye: [section.x, section.y, section.z],
      target: [p.x, Math.max(1, p.z), p.y],
      fov: 56,
    };
  if (["Rinkside", "High slot", "Goal line", "Draw"].includes(camera)) {
    const sign = end ?? (p.x < 0 ? -1 : 1);
    const z = limit(p.y, -37, 37);
    let eye: Vec3, focus: Vec3, width: number;
    if (camera === "Draw") {
      // Stay on the broadcast side of the line through the drop.
      eye = [p.x * 0.79, 17, 26 + z * 0.72];
      focus = [p.x, 1.45, z];
      width = 35;
    } else if (camera === "High slot") {
      // Elevated reverse from beyond the end glass. As play goes wide,
      // pull out to keep the puck and crease together.
      eye = [sign * 108, 25, 7];
      focus = [p.x, 1.2, z];
      width = 42;
    } else if (camera === "Goal line") {
      eye = [sign * 87, 11, 35.2];
      focus = [p.x, 1.7, z];
      width = 30;
    } else {
      // Rinkside lenses sit inside the glass. Rise slightly when the puck
      // arrives on the near wall so the carrier stays between us and the ice.
      eye = [p.x * 0.71, 8.2 + Math.max(0, z - 14) * 0.39, 38];
      focus = [p.x, 1.8, z];
      width = 43;
    }
    focus = [focus[0], Math.max(focus[1], p.z), focus[2]];
    const dist = Math.hypot(eye[0] - focus[0], eye[1] - focus[1], eye[2] - focus[2]);
    return {
      eye,
      target: focus,
      near: 0.35,
      fov: lens(Math.max(width * 0.57, Math.min(width, dist * 1.3) / Math.max(aspect, 0.55)), dist),
    };
  }
  if (camera === "Wide" || camera === "Overhead") {
    const overhead = camera === "Overhead";
    const pull = Math.max(1, 0.78 / aspect);
    const eye: Vec3 = overhead ? [0, 151 * pull, 0.02] : [0, 69 * pull, 6 + 114 * pull];
    return {
      eye,
      target: [0, 0, overhead ? 0 : 6],
      fov: overhead
        ? lens(Math.max(100, 230 / aspect), 151 * pull)
        : lens(Math.max(84, 294 / aspect), 133 * pull),
    };
  }
  if (camera === "End zone")
    return { eye: [144, 53, 0], target: [39, 0, 0], fov: Math.max(62, lens(96 / aspect, 67)) };
  const eye: Vec3 = [leadX * (0.38 + 0.13 * atNet), 54 - atNet * 11, 86 - 17 * atNet];
  const dist = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]);
  // A portrait picture otherwise fits half the rink across a phone and
  // reduces a full stride to a couple of pixels. Keep the Director near
  // play, opening out a little for a loose puck or a fast breakout.
  const portrait = limit((1.42 - aspect) / 0.62, 0, 1);
  const opening = p.owner < 0 ? 9 : limit((Math.hypot(p.vx, p.vy) - 14) * 0.45, 0, 6);
  const width = mix(100, 54 + opening, portrait) * (1 - atNet) + mix(55, 43, portrait) * atNet;
  // Fullscreen phones are narrower than the embedded 4:5 picture.
  // Open the lens a little further before limiting the vertical field.
  return { eye, target, fov: lens(Math.max(49 - 14 * atNet, width / Math.max(0.6, aspect)), dist) };
}
/** Keep the keeper and the skater together from pickup through release.
 * Aim between their sight lines. The goal is much closer to this end camera
 * than the shooter, so aiming halfway down the ice crowds the bottom edge. */
export function approachShot(f: Frame, aspect: number): CameraShot {
  const shooter = f.players.find((a) => a.i === f.approach?.shooter);
  const keeper = f.players.find((a) => a.i === f.approach?.goalie);
  const sign = Math.sign(keeper?.x || f.puck.x) || 1;
  const eye: Vec3 = [sign * 109, 25, 8];
  const front = 89 * sign;
  const x = shooter?.x ?? f.puck.x;
  const z = shooter?.y ?? f.puck.y;
  const near = Math.hypot(eye[0] - front, eye[1] - 2, eye[2]);
  const far = Math.hypot(eye[0] - x, eye[1] - 3, eye[2] - z);
  const t = near / (near + far);
  const target: Vec3 = [mix(front, x, t), mix(2, 3, t), z * t];
  // Project the endpoints onto a unit-depth viewing plane. A margin leaves
  // space for sticks, pads and the small lag in the broadcast zoom.
  const dx = target[0] - eye[0],
    dy = target[1] - eye[1],
    dz = target[2] - eye[2];
  const flat = Math.hypot(dx, dz),
    len = Math.hypot(flat, dy);
  let slope = 0.19;
  function include(px: number, py: number, pz: number) {
    const ax = px - eye[0],
      ay = py - eye[1],
      az = pz - eye[2];
    const depth = (ax * dx + ay * dy + az * dz) / len;
    const right = (az * dx - ax * dz) / flat;
    const up = (ay * flat - ((ax * dx + az * dz) * dy) / flat) / len;
    slope = Math.max(
      slope,
      Math.abs(right) / (depth * Math.max(0.2, aspect)),
      Math.abs(up) / depth,
    );
  }
  for (const post of [-3.2, 3.2]) {
    include(front, 0, post);
    include(front, 4.2, post);
    include(sign * 92.3, 0, post);
  }
  for (const actor of [shooter, keeper])
    if (actor) {
      include(actor.x, 0, actor.y);
      include(actor.x, 6.6, actor.y);
    }
  include(f.puck.x, f.puck.z, f.puck.y);
  return { eye, target, fov: (Math.atan(slope * 1.22) * 360) / Math.PI };
}

/** Track the threatened goal from above the hash marks. Keep the keeper
 * and both posts visible through a save, including a freeze or outlet. */
export function creaseShot(f: Frame, aspect: number, end?: number): CameraShot {
  const puck = f.puck;
  const keeper = f.players.find((a) => a.i === (f.saveContact?.goalie ?? f.approach?.goalie));
  const sign = Math.sign(keeper?.x ?? end ?? puck.x + puck.vx * 0.12) || 1;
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
// Pick an unobstructed line to the player's chest from the broadcast
// side. The frame is stationary during the whistle, so the choice holds
// through the call and is reproducible when seeking.
export function penaltyEye(frame: Frame, offender: Actor): Vec3 {
  const x = offender.x,
    z = offender.y;
  const towardMiddle = x > 0 ? -1 : 1;
  let best = Infinity;
  let camera: Vec3 = [x + 23 * towardMiddle, 15, limit(z, -32, 32)];
  for (const angle of [0.32, -0.32, 0.78, -0.78, 1.18, -1.18, 1.51, -1.51, 1.88, -1.88]) {
    const dx = towardMiddle * 24 * Math.sin(angle),
      dz = 24 * Math.cos(angle);
    const cx = x + dx,
      cz = z + dz;
    if (Math.hypot(Math.max(0, Math.abs(cx) - 72), Math.max(0, Math.abs(cz) - 14.5)) > 26) continue;
    let cost = Math.abs(angle) * 0.12;
    for (const other of frame.players) {
      if (other.i === offender.i) continue;
      const ax = other.x - x,
        az = other.y - z;
      const t = (ax * dx + az * dz) / (24 * 24);
      if (t <= 0 || t >= 0.6) continue;
      const side = Math.abs(ax * dz - az * dx) / 24;
      const above = Math.max(0, 3 + 8 * t - 6.65);
      cost += Math.max(0, 3 - Math.hypot(side, above)) ** 2;
    }
    if (cost < best) {
      best = cost;
      camera = [cx, 11, cz];
    }
  }
  return camera;
}

export type Eyes = { center: Vector3; player: Actor };
/** Keep skating geometry, crease distance, player slots and fight direction here.
 * Shared stage code owns the choice, lens, interpolation and input lifecycle. */
export function hockeyCameras(
  teams: readonly Team[],
  end: () => number | undefined = () => undefined,
): DirectorAdapter<Frame, number, Eyes> {
  const subjects = new Map<string, number | ((frame: Frame) => number)>();
  subjects.set("Referee", 40);
  for (const [side, team] of teams.entries()) {
    for (let slot = 0; slot < 20; slot++)
      subjects.set(actorView(teams, side, slot), side * 20 + slot);
    subjects.set(
      side === 0 ? "Away goalie" : "Home goalie",
      (frame) =>
        frame.players.find((p) => p.side === side && p.slot >= 18)?.i ?? 20 * side + team.starter,
    );
  }
  return {
    automatic: "Director",
    fixed: new Set([
      "Wide",
      "Overhead",
      "End zone",
      "Crease",
      "Draw",
      "High slot",
      "Rinkside",
      "Goal line",
      "Away bench",
      "Home bench",
      "Penalty call",
    ]),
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
      "Stands. Drag or use the arrow keys to turn. Pinch, scroll or press plus or minus to zoom. Zoom further for binoculars. Press Home to follow the puck.",
    free: {
      name: "Free",
      home: { position: [-10, 36, 64], target: [0, 1, 0], fov: 48, radius: 112, floor: 2 },
    },
    emphasis: (frame) => limit((Math.abs(frame.puck.x) - 40) / 34, 0, 1),
    shot(station, frame, aspect, tight) {
      if (station === "Away bench" || station === "Home bench") {
        const side = station === "Home bench" ? 1 : -1;
        const eye: Vec3 = [side * 13, 9, -24];
        const target: Vec3 = [side * 19, 4.75, -47];
        return { eye, target, fov: lens(Math.max(9, 21 / Math.max(0.45, aspect)), 24) };
      }
      if (station === "Penalty call") {
        const offender = frame.players.find((p) => p.i === frame.infraction);
        if (offender) {
          const x = offender.x,
            z = offender.y;
          const eye = penaltyEye(frame, offender);
          const target: Vec3 = [x, 3, z];
          const distance = Math.hypot(eye[0] - x, eye[1] - 3, eye[2] - z);
          return { eye, target, fov: lens(Math.max(13.5, 16 / Math.max(0.45, aspect)), distance) };
        }
      }
      if (station === "High slot" && frame.approach) return approachShot(frame, aspect);
      if (station === "Crease") return creaseShot(frame, aspect, end());
      const p = frame.puck;
      const view = frameShot(station, p, aspect, tight, end());
      // A near-board rush fills a portrait seat's horizontal field much
      // sooner than a far-side one. Bound follow lag by the viewing distance.
      const slack = seatEye(station)
        ? Math.hypot(view.eye[0] - p.x, view.eye[1] - p.z, view.eye[2] - p.y) *
          Math.min(aspect, 1) *
          0.22
        : Infinity;
      // The same lateral lag takes up more of a fullscreen phone. Follow
      // more closely through a turnover or a diagonal clearance at the wall.
      const lead = station === "Director" ? Math.min(1, aspect / 0.8) : 1;
      view.tracking = {
        point: [p.x, Math.max(1, p.z), p.y],
        margin: [Math.min(13 * lead, slack), 4, Math.min(10 * lead, slack)],
      };
      return view;
    },
    follow(frame, _id, pov) {
      const { puck: p } = frame;
      const x = p.x - pov.center.x,
        z = p.y - pov.center.z;
      const distance = Math.hypot(x, z);
      // The engine releases the puck from the actor's position. Keep a
      // forward sight line as it leaves the stick, even at zero separation.
      const actor = pov.player;
      const movingPuck = Math.hypot(p.vx, p.vy) > 2 && p.owner < 0;
      const toward = (actor.side === 0 ? 1 : -1) * (frame.period % 2 ? 1 : -1);
      const heading = movingPuck
        ? Math.atan2(p.vy, p.vx)
        : Math.hypot(actor.vx, actor.vy) > 1
          ? Math.atan2(actor.vy, actor.vx)
          : toward > 0
            ? 0
            : Math.PI;
      const offset = Math.atan2(z, x) - heading;
      const yaw =
        heading +
        Math.atan2(Math.sin(offset), Math.cos(offset)) * limit((distance - 0.25) / 1.8, 0, 1);
      const sight = Math.max(5.5, distance);
      return {
        eye: [pov.center.x, pov.center.y, pov.center.z],
        target: [
          pov.center.x + Math.cos(yaw) * sight,
          Math.max(0.8, p.z),
          pov.center.z + Math.sin(yaw) * sight,
        ],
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
