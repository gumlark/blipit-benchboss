import type { PerspectiveCamera } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export interface FreeView {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  radius: number;
  floor: number;
}
const HELP =
  "Arrow keys pan. Hold Shift with an arrow key to orbit. Plus and minus zoom. Press Home to reset.";
const DOUBLE_TAP = { ms: 320, px: 28 };

/** The camera a viewer flies by hand, by mouse, touch or keyboard, kept inside the venue. */
export class FreeCamera {
  private readonly controls: OrbitControls;
  private readonly tabIndex: number;
  private readonly description: string | null;
  private readonly touchAction: string;
  private press: { t: number; x: number; y: number } | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly home: FreeView,
    private readonly invalidate?: () => void,
  ) {
    this.touchAction = canvas.style.touchAction;
    this.controls = new OrbitControls(camera, canvas);
    this.controls.maxPolarAngle = Math.PI / 2 - 0.03;
    this.controls.minDistance = 3;
    this.controls.maxDistance = home.radius * 2;
    this.controls.keyPanSpeed = 24;
    this.controls.keyRotateSpeed = 6;
    this.description = canvas.getAttribute("aria-description");
    canvas.setAttribute("aria-description", HELP);
    this.tabIndex = canvas.tabIndex;
    canvas.tabIndex = 0;
    this.controls.listenToKeyEvents(canvas);
    this.controls.addEventListener("change", this.redraw);
    canvas.addEventListener("pointerdown", this.handleDown);
    canvas.addEventListener("pointerup", this.handleUp);
    canvas.addEventListener("keydown", this.handleKey);
    this.reset();
  }

  // OrbitControls emits change during keyboard, wheel, touch and pointer
  // input, and during update() while inertia is settling. Defer the dirty
  // flag until the current renderer pass has cleared its own invalidation.
  private redraw = () => {
    if (this.invalidate) queueMicrotask(this.invalidate);
  };

  reset(): void {
    this.camera.position.set(...this.home.position);
    this.controls.target.set(...this.home.target);
    this.camera.fov = this.home.fov;
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  update(): void {
    const { target } = this.controls;
    this.controls.update();
    target.clampLength(0, this.home.radius);
    target.y = Math.max(target.y, 0);
    this.camera.position.y = Math.max(this.home.floor, this.camera.position.y);
    this.camera.lookAt(target);
  }

  private handleDown = ({ isPrimary, timeStamp, clientX, clientY }: PointerEvent): void => {
    // A second finger makes it a pinch, not a tap.
    this.press = isPrimary ? { t: timeStamp, x: clientX, y: clientY } : null;
  };

  private handleUp = ({ timeStamp, clientX, clientY }: PointerEvent): void => {
    const { press, lastTap } = this;
    const near = (p: { x: number; y: number }) =>
      Math.hypot(clientX - p.x, clientY - p.y) < DOUBLE_TAP.px;
    this.press = null;
    this.lastTap = null;
    if (!press || timeStamp - press.t > DOUBLE_TAP.ms || !near(press)) return;
    if (lastTap && timeStamp - lastTap.t < DOUBLE_TAP.ms * 1.5 && near(lastTap)) this.reset();
    else this.lastTap = { t: timeStamp, x: clientX, y: clientY };
  };

  private handleKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Home") this.reset();
    else if (event.key === "+" || event.key === "=") this.controls.dollyIn(0.8);
    else if (event.key === "-") this.controls.dollyOut(0.8);
    else return;
    event.preventDefault();
  };

  dispose(): void {
    this.controls.removeEventListener("change", this.redraw);
    this.controls.dispose();
    this.canvas.tabIndex = this.tabIndex;
    if (this.canvas.getAttribute("aria-description") === HELP) {
      if (this.description === null) this.canvas.removeAttribute("aria-description");
      else this.canvas.setAttribute("aria-description", this.description);
    }
    this.canvas.style.touchAction = this.touchAction;
    this.canvas.removeEventListener("pointerdown", this.handleDown);
    this.canvas.removeEventListener("pointerup", this.handleUp);
    this.canvas.removeEventListener("keydown", this.handleKey);
  }
}
