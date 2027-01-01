import { expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { CameraDirector } from "@blipit/sports-core/stage";
import type { Frame, Puck } from "@blipit/engine";
import { frameShot, hockeyCameras, sample } from "./director";

function live(tick: number, puck: Partial<Puck>): Frame {
  return {
    phase: "play",
    period: 1,
    clock: 1200 - tick / 5,
    score: [0, 0],
    event: "",
    tick,
    puck: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, ...puck },
    players: [],
  };
}

// Exercise the production FOV and follow filters, including the aim limits
// applied by the shared director after obtaining the sport's shot.
function rig(aspect: number) {
  const camera = new PerspectiveCamera(45, aspect, 0.08, 600);
  const canvas = new EventTarget() as HTMLCanvasElement;
  canvas.removeAttribute = () => {};
  const director = new CameraDirector(camera, canvas, hockeyCameras([]), () => {});
  const point = new Vector3();
  return (f: Frame, cut: boolean, seconds: number) => {
    director.show("Director", f, new Map(), cut, seconds);
    camera.updateMatrixWorld(true);
    const p = f.puck;
    point.set(p.x, p.z, p.y).project(camera);
    return Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z) > 1 ? Infinity : 0);
  };
}

const phones = [320 / 900, 390 / 844, 9 / 16, 4 / 5];

it.each([5, 15, 60])("keeps a received pass visible in portrait at %i fps", (hz) => {
  // Probe ticks 505–509. The receiving frame retains the incoming velocity
  // even though the puck is already in player 28's possession.
  const pass = [
    live(505, { x: 76.67, y: -12.55, vx: -5.47, vy: 1.33, owner: 36 }),
    live(506, { x: 75.12, y: -11.64, vx: -9.5, vy: 2.81, owner: 36 }),
    live(507, { x: 72.61, y: -10.36, vx: -63.14, vy: -48.28, vz: 2 }),
    live(508, { x: 71.03, y: -11.57, vx: -63.14, vy: -48.28, owner: 28 }),
    live(509, { x: 68.45, y: -8.38, vx: -12.05, vy: 14.91, owner: 28 }),
  ];
  for (const aspect of phones) {
    const show = rig(aspect);
    const dt = Math.min(0.1, 1 / hz);
    let worst = show(pass[0], true, dt);
    for (let i = 1; i < pass.length; i++) {
      for (let n = 1; n <= hz / 5; n++) {
        const f = sample(pass[i - 1], pass[i], (5 * n) / hz);
        worst = Math.max(worst, show(f, false, dt));
      }
    }
    expect(worst).toBeLessThan(0.9);
  }
});

it("contains fast clearances after cuts at either end and along both walls", () => {
  for (const aspect of phones) {
    const show = rig(aspect);
    let worst = 0;
    for (const x of [-95, -80, -70, 0, 70, 80, 95]) {
      for (const y of [-41, -20, 0, 20, 41]) {
        if (Math.hypot(Math.max(0, Math.abs(x) - 72), Math.max(0, Math.abs(y) - 14.5)) > 27.87)
          continue;
        for (const speed of [67, 85, 150]) {
          for (let n = 0; n < 16; n++) {
            const angle = (n * Math.PI) / 8;
            const vx = Math.cos(angle) * speed;
            const vy = Math.sin(angle) * speed;
            worst = Math.max(worst, show(live(0, { x, y, vx, vy }), true, 0));
          }
        }
      }
    }
    expect(worst).toBeLessThan(0.9);
  }
});

it("preserves the tight embedded portrait lens and room for a loose puck", () => {
  for (const [owner, width] of [
    [0, 54],
    [-1, 63],
  ]) {
    const shot = frameShot("Director", live(0, { owner }).puck, 0.8, 0);
    const distance = new Vector3(...shot.eye).distanceTo(new Vector3(...shot.target));
    expect(2 * distance * 0.8 * Math.tan((shot.fov * Math.PI) / 360)).toBeCloseTo(width);
  }
});
