import { Vector3, type PerspectiveCamera } from "three";
import { FreeCamera, type FreeView } from "./FreeCamera";
import { ask, magnified, usesGlasses } from "./closeUp";
import { LookControls } from "./LookControls";
import type { Vec3 } from "./coordinates";

type Key = string | number;
type Choices = { has(station: string): boolean };
export type CameraShot = {
  eye: Vec3;
  target: Vec3;
  fov: number;
  near?: number;
  /** Limits lag in world units during an abrupt reversal on the field. */
  tracking?: { point: Vec3; margin: Vec3 };
};
export type DirectorAdapter<Frame, ID extends Key, Subject> = {
  automatic: string;
  fixed?: Choices;
  seats?: Choices;
  seatLabel?: string;
  seatScreen?(name: string, frame: Frame, aspect: number): CameraShot;
  free?: { name: string; home: FreeView };
  /** Set of views outside the building. Venue layer 1 contains overhead obstructions. */
  outside?: Choices;
  subjects?: ReadonlyMap<string, ID | ((frame: Frame) => ID | undefined)>;
  /** Desired lens pressure from wide (0) to tight (1). */
  emphasis(frame: Frame): number;
  shot(name: string, frame: Frame, aspect: number, tightness: number): CameraShot;
  follow?(frame: Frame, id: ID, subject: Subject, aspect: number): CameraShot;
  insert?(frame: Frame, aspect: number): CameraShot | undefined;
};
export type CameraProgram<ID extends Key> =
  | { kind: "free"; home: FreeView }
  | { kind: "subject"; id: ID; shot: CameraShot }
  | { kind: "automatic" | "seat" | "fixed" | "insert"; shot: CameraShot };

const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const approach = (value: number, target: number, t: number) => value + (target - value) * t;
export const lensForHeight = (height: number, distance: number) =>
  (Math.atan((height * 0.5) / distance) * 360) / Math.PI;

/** Deterministic shot selection is separate from interpolation and browser input.
 * A named seat or participant retains priority over an automatic cutaway. */
export function selectCamera<Frame, ID extends Key, Subject>(
  adapter: DirectorAdapter<Frame, ID, Subject>,
  station: string,
  frame: Frame,
  subjects: ReadonlyMap<ID, Subject>,
  aspect: number,
  tightness: number,
): CameraProgram<ID> {
  if (adapter.free?.name === station) return { kind: "free", home: adapter.free.home };
  if (adapter.seats?.has(station))
    return { kind: "seat", shot: adapter.shot(station, frame, aspect, tightness) };
  if (adapter.fixed?.has(station))
    return { kind: "fixed", shot: adapter.shot(station, frame, aspect, tightness) };
  const resolve = adapter.subjects?.get(station);
  const id = typeof resolve === "function" ? resolve(frame) : resolve;
  if (id !== undefined && adapter.follow) {
    const subject = subjects.get(id);
    if (subject !== undefined)
      return { kind: "subject", id, shot: adapter.follow(frame, id, subject, aspect) };
  }
  const insert = adapter.insert?.(frame, aspect);
  if (insert) return { kind: "insert", shot: insert };
  return { kind: "automatic", shot: adapter.shot(adapter.automatic, frame, aspect, tightness) };
}

/** One lifetime per canvas. Seeking resets the motion filter, changing seats resets
 * the view offsets, and hand-offs release keyboard, pointer and wheel handlers. */
export class CameraDirector<Frame, ID extends Key, Subject> {
  private free?: FreeCamera;
  private seat?: LookControls;
  private station?: string;
  private attention: "play" | "screen" | "manual" = "play";
  private watchingScreen = false;
  private recenter = false;
  private notifySeat(next: "play" | "screen" | "manual") {
    this.attention = next;
    this.canvas.setAttribute("data-seat-look", next);
    this.canvas.dispatchEvent(new Event("seat-look", { bubbles: true }));
  }
  private seatAim = (event: Event) => {
    const mode = (event as CustomEvent<string>).detail;
    if (mode === "play") this.reset();
    else if (mode === "screen" && this.adapter.seatScreen) {
      this.watchingScreen = true;
      this.yaw = this.pitch = 0;
      this.setLens();
      this.notifySeat("screen");
      this.invalidate();
    }
  };
  private kind?: CameraProgram<ID>["kind"];
  private closeUp = { asked: 1 };
  private zoom = 1;
  private setLens(factor?: number) {
    this.closeUp = factor === undefined ? { asked: 1 } : ask(this.closeUp, factor);
    this.zoom = magnified(this.closeUp);
    if (usesGlasses(this.closeUp)) this.canvas.setAttribute("data-binoculars", "true");
    else this.canvas.removeAttribute("data-binoculars");
  }
  private yaw = 0;
  private pitch = 0;
  private aimed = new Vector3();
  private desired = new Vector3();
  private tight = 0;
  constructor(
    private camera: PerspectiveCamera,
    private canvas: HTMLCanvasElement,
    private adapter: DirectorAdapter<Frame, ID, Subject>,
    private invalidate: () => void,
  ) {}
  private reset = () => {
    this.watchingScreen = false;
    if (this.seat) {
      this.recenter = true;
      this.notifySeat("play");
    }
    this.setLens();
    this.yaw = 0;
    this.pitch = 0;
    this.invalidate();
  };
  private change(station: string, program: CameraProgram<ID>) {
    this.dispose();
    this.station = station;
    this.kind = program.kind;
    this.reset();
    if (program.kind === "free") {
      this.camera.near = 1;
      this.free = new FreeCamera(this.camera, this.canvas, program.home, this.invalidate);
    } else if (program.kind === "seat") {
      this.seat = new LookControls(
        this.canvas,
        this.adapter.seatLabel ?? "Drag to turn, pinch or scroll to zoom. Home to follow.",
        {
          lens: () => ({ fov: this.camera.fov, zoom: this.zoom }),
          onHome: this.reset,
          onTurn: (x, y) => {
            if (this.attention !== "manual") this.notifySeat("manual");
            this.yaw += x;
            this.pitch = limit(this.pitch + y, -1.2, 1.2);
            this.invalidate();
          },
          onZoom: (z) => {
            this.setLens(z);
            this.invalidate();
          },
        },
      );
      this.notifySeat("play");
      this.canvas.addEventListener("seat-aim", this.seatAim);
      this.canvas.addEventListener("dblclick", this.reset);
    }
  }
  show(
    station: string,
    frame: Frame,
    subjects: ReadonlyMap<ID, Subject>,
    jump: boolean,
    seconds: number,
  ): ID | undefined {
    const camera = this.camera;
    const fresh = jump || this.station !== station || this.kind === "insert";
    const goal = limit(this.adapter.emphasis(frame), 0, 1);
    this.tight = approach(this.tight, goal, fresh ? 1 : 1 - Math.exp(-Math.max(0, seconds) * 3.1));
    const program = selectCamera(this.adapter, station, frame, subjects, camera.aspect, this.tight);
    const change = this.station !== station || program.kind !== this.kind;
    if (change) this.change(station, program);
    if (this.adapter.outside?.has(station)) camera.layers.disable(1);
    else camera.layers.enable(1);
    if (program.kind === "free") {
      this.free?.update();
      return;
    }
    const onScreen = program.kind === "seat" && this.watchingScreen;
    const v =
      (onScreen && this.adapter.seatScreen?.(station, frame, camera.aspect)) || program.shot;
    const cut =
      fresh || change || this.recenter || program.kind === "subject" || program.kind === "insert";
    this.recenter = false;
    const speed = cut ? 1 : 1 - Math.exp(-Math.max(0, seconds) * 6.2);
    camera.position.lerp(this.desired.set(...v.eye), speed);
    const held = program.kind === "seat" && this.attention === "manual";
    if (!held)
      this.aimed.lerp(
        this.desired.set(...v.target),
        program.kind === "fixed" || onScreen ? 1 : speed,
      );
    if (!held && v.tracking && program.kind !== "fixed") {
      const { point, margin } = v.tracking;
      for (let axis = 0; axis < 3; axis++)
        this.aimed.setComponent(
          axis,
          limit(
            this.aimed.getComponent(axis),
            point[axis] - margin[axis],
            point[axis] + margin[axis],
          ),
        );
    }
    camera.near = v.near ?? 1;
    camera.fov = limit(approach(camera.fov, v.fov / this.zoom, this.seat ? 1 : speed), 6, 115);
    camera.lookAt(this.aimed);
    if (this.seat) {
      camera.rotateY(this.yaw);
      camera.rotateX(this.pitch);
    }
    camera.updateProjectionMatrix();
    return program.kind === "subject" ? program.id : undefined;
  }
  dispose() {
    this.free?.dispose();
    this.free = undefined;
    if (this.seat) {
      this.seat.dispose();
      this.setLens();
      this.canvas.removeAttribute("data-seat-look");
      this.canvas.removeEventListener("seat-aim", this.seatAim);
      this.canvas.removeEventListener("dblclick", this.reset);
      this.seat = undefined;
    }
    this.station = undefined;
    this.kind = undefined;
  }
}
