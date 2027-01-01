import { expect, it } from "vitest";
import { InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, Scene, Vector3 } from "three";
import type { Actor, Frame } from "@blipit/engine";
import { brake, iceEffects } from "./iceEffects";

const rush: Actor = { i: 0, slot: 0, side: 0, x: 3, y: 5, vx: 18, vy: 0, action: "skate" };
const stop: Actor = { ...rush, x: 5, y: 5, vx: 2, action: "glide" };
const shot = (tick: number, ...players: Actor[]): Frame => ({
  tick,
  players,
  period: 1,
  clock: 100,
  phase: "play",
  score: [0, 0],
  event: "",
  puck: { owner: -1, x: 6, y: 7, z: 0, vx: 0, vy: 0, vz: 0 },
});
function rink() {
  const scene = new Scene(),
    material = new MeshBasicMaterial();
  const effects = iceEffects(scene, material);
  const instances = scene.children.filter((c): c is InstancedMesh => c instanceof InstancedMesh);
  const snow = instances.find((m) => m.material !== material)!;
  const shadows = instances.find((m) => m.material === material)!;
  const render = (a: Frame, b: Frame, enabled = true, tick = b.tick) => {
    effects.begin(a, b, enabled);
    effects.finish(tick, new Vector3(b.puck.x, b.puck.z, b.puck.y));
    return snow.instanceMatrix.array.slice(0, snow.count * 16);
  };
  return { effects, shadows, snow, render };
}
function position(m: InstancedMesh, index: number) {
  const matrix = new Matrix4();
  m.getMatrixAt(index, matrix);
  return new Vector3().setFromMatrixPosition(matrix);
}

it("uses momentum lost along the skating direction, including a sharp cut", () => {
  expect(brake(rush, stop, 0.2)).toEqual({ x: 5, z: 5, dx: 1, dz: 0, force: 1, id: 0 });
  expect(brake({ ...rush, vx: 0, vy: -18 }, { ...stop, vx: 9, vy: 0 }, 0.2)).toMatchObject({
    dx: 0,
    dz: -1,
    force: 1,
  });
  expect(brake(rush, { ...stop, vx: 13 }, 0.2)?.force).toBeCloseTo(5 / 12);
  expect(brake(rush, { ...stop, vx: 15 }, 0.2)).toBeUndefined();
  expect(brake({ ...rush, vx: 11 }, stop, 0.2)).toBeUndefined();
  expect(brake(rush, { ...stop, x: 28 }, 0.2)).toBeUndefined();
  expect(brake(rush, { ...stop, i: 20 }, 0.2)).toBeUndefined();
  for (const dt of [0, -0.2, 0.6]) expect(brake(rush, stop, dt)).toBeUndefined();
});

it("launches a fan on impact, holds it exactly during pause and clears it after landing", () => {
  const { render, snow } = rink(),
    a = shot(20, rush),
    b = shot(21, stop);
  render(a, b, true, 20.9);
  expect(snow.count).toBe(0);
  const initial = render(b, b);
  expect(snow.count).toBe(21);
  const start = position(snow, 0);
  expect(start.x).toBeGreaterThan(stop.x);
  expect(start.y).toBeCloseTo(0.075);
  for (let i = 0; i < 4; i++) expect(render(b, b)).toEqual(initial);
  const later = render(b, shot(22, stop));
  expect(later).not.toEqual(initial);
  expect(position(snow, 0).y).toBeGreaterThan(start.y);
  expect(position(snow, 0).x).toBeGreaterThan(start.x);
  render(shot(24, stop), shot(25, stop));
  expect(snow.count).toBe(0);
});

it("does not resurrect snow after low quality, reduced motion, cuts, draws or a rewind", () => {
  const { render, snow, shadows } = rink(),
    a = shot(20, rush),
    b = shot(21, stop);
  for (const next of [
    b,
    { ...b, event: "faceoff" },
    { ...b, phase: "intermission" as const },
    { ...b, tick: 17 },
  ]) {
    render(a, b);
    expect(snow.count).toBe(21);
    // The arena passes one combined effects flag for low quality and reduced motion.
    render(a, next, next !== b);
    expect(snow.count).toBe(0);
    expect(shadows.count).toBe(1);
    render(b, b);
    expect(snow.count).toBe(0);
  }
  render(a, shot(21, { ...stop, i: 5 }));
  expect(snow.count).toBe(0);
});

it("keeps transformed foot and puck shadows even with particles off", () => {
  const { effects, snow, shadows } = rink();
  const root = new Object3D();
  root.position.set(5, 0, -8);
  root.rotation.y = Math.PI / 2;
  root.scale.setScalar(3);
  effects.begin(shot(20, rush), shot(21, stop), false);
  const foot = new Vector3(0.5, 0.1, 1);
  effects.foot(root, foot);
  effects.finish(21, new Vector3(8, 1, 4));
  expect(snow.count).toBe(0);
  expect(shadows.count).toBe(2);
  const ankle = position(shadows, 0);
  // The contact patch sits 44 mm ahead of the ankle, rotated into +X.
  expect(ankle.x).toBeCloseTo(8 + 0.044 * root.scale.x);
  expect(ankle.z).toBeCloseTo(-9.5);
  expect(ankle.y).toBeCloseTo(0.029);
  expect(position(shadows, 1).x).toBeCloseTo(8);
  expect(position(shadows, 1).z).toBeCloseTo(4);
  expect(foot.toArray()).toEqual([0.5, 0.1, 1]);
});

it("bounds simultaneous snow emissions to the allocated instance buffer", () => {
  const { render, snow } = rink();
  const unit = (actor: Actor) => Array.from({ length: 14 }, (_, i) => ({ ...actor, i }));
  const data = render(shot(30, ...unit(rush)), shot(31, ...unit(stop)));
  expect(snow.count).toBe(snow.instanceMatrix.count);
  expect(data.every(Number.isFinite)).toBe(true);
});
