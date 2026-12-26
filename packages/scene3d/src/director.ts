import type { Frame, Actor, Puck } from "@blipit/engine";
import type { Team } from "@blipit/league";
import { PerspectiveCamera, Vector3 } from "three";
import { LookControls, FreeCamera, type Vec3 } from "@blipit/sports-core/stage";
import { namedView, seats } from "./cameras";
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
type View = { eye: Vec3; target: Vec3; fov: number };
const lens = (height: number, distance: number) =>
  (Math.atan((height * 0.5) / distance) * 360) / Math.PI;
/** Keep the action on one axis. Open up over center ice and push in at the dots. */
export function frameShot(camera: string, p: Puck, aspect: number, atNet: number): View {
  const leadX = limit(p.x + p.vx * 0.22, -91, 91);
  const leadZ = limit(p.y + p.vy * 0.13, -35, 35);
  const target: Vec3 = [leadX, 1.5, leadZ];
  const section = seats.get(camera);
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
export type Eyes = { center: Vector3; player: Actor };
export class Director {
  private free?: FreeCamera;
  private seat?: LookControls;
  private station = "";
  private zoom = 1;
  private yaw = 0;
  private pitch = 0;
  private cut = true;
  private aimed = new Vector3();
  private names = new Map<string, number>();
  private tight = 0;
  constructor(
    private camera: PerspectiveCamera,
    private canvas: HTMLCanvasElement,
    teams: readonly Team[],
    private invalidate: () => void,
  ) {
    for (const [side, team] of teams.entries())
      for (let slot = 0; slot < 20; slot++) this.names.set(namedView(team, slot), side * 20 + slot);
  }
  private reset = () => {
    this.zoom = 1;
    this.yaw = 0;
    this.pitch = 0;
    this.invalidate();
  };
  private change(station: string) {
    this.dispose();
    this.station = station;
    this.cut = true;
    this.reset();
    if (station === "Free") {
      this.free = new FreeCamera(this.camera, this.canvas, {
        position: [-10, 36, 64],
        target: [0, 1, 0],
        fov: 48,
        radius: 112,
        floor: 2,
      });
    } else if (station.startsWith("Seat")) {
      this.seat = new LookControls(
        this.canvas,
        "Stands. Drag to turn, pinch or scroll to zoom. Home to follow.",
        {
          lens: () => ({ fov: this.camera.fov, zoom: this.zoom }),
          onHome: this.reset,
          onTurn: (x, y) => {
            this.yaw += x;
            this.pitch = limit(this.pitch + y, -1.2, 1.2);
            this.invalidate();
          },
          onZoom: (z) => {
            this.zoom = limit(this.zoom * z, 0.8, 8);
            this.invalidate();
          },
        },
      );
      this.canvas.addEventListener("dblclick", this.reset);
    }
  }
  show(station: string, frame: Frame, eyes: Map<number, Eyes>, jump: boolean, seconds: number) {
    if (this.station !== station) this.change(station);
    const camera = this.camera;
    camera.layers.enable(1);
    if (station === "Wide" || station === "Overhead") camera.layers.disable(1);
    if (this.free) {
      this.free.update();
      camera.layers.disable(1);
      return;
    }
    const { puck: p } = frame;
    let focus = this.names.get(station);
    if (station === "Referee") focus = 40;
    if (station.endsWith("goalie"))
      focus =
        frame.players.find((a) => a.side === (station === "Home goalie" ? 1 : 0) && a.slot >= 18)
          ?.i ?? (station === "Home goalie" ? 38 : 18);
    const pov = focus === undefined ? undefined : eyes.get(focus);
    const fresh = jump || this.cut;
    this.cut = false;
    if (pov) {
      camera.position.copy(pov.center);
      const away = Math.hypot(p.x - pov.center.x, p.y - pov.center.z);
      camera.fov = limit(92 - away * 0.43, 47, 82);
      camera.near = 0.14;
      // A carrier needs to see the rush over the puck. Keep the blade below
      // center without pitching the head straight down at the skates.
      const sight = Math.max(1, 5.5 / Math.max(0.05, away));
      camera.lookAt(
        pov.center.x + (p.x - pov.center.x) * sight,
        0.8,
        pov.center.z + (p.y - pov.center.z) * sight,
      );
      camera.updateProjectionMatrix();
      return focus;
    }
    const duel = station === "Director" ? exchange(frame) : undefined;
    if (duel) {
      const { center, t } = duel;
      const viewY = center.y > 14 ? -1 : 1;
      camera.position.set(
        center.x - (center.x > 0 ? 1 : -1) * (13 - t),
        12,
        center.y + viewY * (23 - t),
      );
      camera.near = 0.4;
      camera.fov = lens(Math.max(12, 23 / camera.aspect), 26);
      this.aimed.set(center.x, 3.2, center.y);
      camera.lookAt(this.aimed);
      camera.updateProjectionMatrix();
      this.cut = true;
      return;
    }
    const goal = limit((Math.abs(p.x) - 40) / 34, 0, 1);
    this.tight = mix(this.tight, goal, fresh ? 1 : 1 - Math.exp(-seconds * 3.1));
    const v = frameShot(station, p, camera.aspect, this.tight);
    const speed = fresh ? 1 : 1 - Math.exp(-seconds * 6.2);
    camera.position.lerp(new Vector3(...v.eye), speed);
    this.aimed.lerp(new Vector3(...v.target), speed);
    // Retain the puck on quick reversals and in portrait layouts.
    this.aimed.x = limit(this.aimed.x, p.x - 13, p.x + 13);
    this.aimed.z = limit(this.aimed.z, p.y - 10, p.y + 10);
    if (station === "Wide" || station === "Overhead" || station === "End zone")
      this.aimed.set(...v.target);
    camera.near = 1;
    camera.fov = limit(mix(camera.fov, v.fov / this.zoom, this.seat ? 1 : speed), 6, 115);
    camera.lookAt(this.aimed);
    if (this.seat) {
      camera.rotateY(this.yaw);
      camera.rotateX(this.pitch);
    }
    camera.updateProjectionMatrix();
  }
  dispose() {
    this.free?.dispose();
    this.free = undefined;
    this.seat?.dispose();
    this.seat = undefined;
    this.canvas.removeEventListener("dblclick", this.reset);
  }
}
