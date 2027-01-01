import { Euler, PerspectiveCamera, Vector3 } from "three";
import { expect, it, vi } from "vitest";
import { recycle } from "@blipit/sports-core/stage";
import { puckAttitude, puckGeometry, puckModel, puckRestHeight } from "./puckModel";

const shot = { tick: 134.5, puck: { x: 24, y: -13, z: 1.3, vx: 86, vy: 8, vz: 14, owner: -1 } };

it("keeps both puck faces three inches across with a one-inch edge and separate rim artwork", () => {
  const mesh = puckGeometry();
  mesh.computeBoundingBox();
  const size = mesh.boundingBox!.getSize(new Vector3()).multiplyScalar(12);
  expect(size.x).toBeCloseTo(3, 6);
  expect(size.z).toBeCloseTo(3, 6);
  expect(size.y).toBeCloseTo(1, 6);
  const { normal, uv, position } = mesh.attributes;
  const caps = new Set<number>();
  let rim = 0;
  for (let i = 0; i < normal.count; i++) {
    const vertical = normal.getY(i);
    if (Math.abs(vertical) > 0.99) {
      caps.add(Math.sign(vertical));
      expect(uv.getY(i)).toBeGreaterThan(0.14);
    } else {
      rim++;
      expect(uv.getY(i)).toBeLessThan(0.14);
    }
    if (Math.abs(position.getY(i)) > 0.0416) {
      expect(Math.hypot(position.getX(i), position.getZ(i))).toBeLessThan(0.125);
    }
  }
  expect(caps.size).toBe(2);
  expect(rim).toBeGreaterThan(0);
  mesh.dispose();
});

it("reproduces the same rolling shot after a seek and holds a stationary puck still", () => {
  const start = puckAttitude(shot);
  expect(start.pitch).not.toBe(0);
  expect(start.roll).not.toBe(0);
  expect(puckAttitude({ ...shot, tick: 135 })).not.toEqual(start);
  expect(puckAttitude(shot)).toEqual(start);
  for (const puck of [
    { ...shot.puck, owner: 0 },
    { ...shot.puck, vx: 0, vy: 0, vz: 0 },
    { ...shot.puck, z: 0 },
  ]) {
    const stopped = puckAttitude({ ...shot, puck });
    expect(stopped).toMatchObject({ pitch: 0, roll: 0 });
    expect(puckAttitude({ tick: 200, puck })).toEqual(stopped);
  }
  const slide = { ...shot.puck, z: 0, vz: 0 };
  const next = { ...slide, x: slide.x + slide.vx / 5 };
  expect(puckAttitude({ tick: 135, puck: next }).spin).not.toEqual(
    puckAttitude({ tick: 134, puck: slide }).spin,
  );
  expect(puckAttitude(shot, 0)).toMatchObject({ pitch: 0, roll: 0 });
  expect(puckAttitude(shot, 1, true)).toMatchObject({ pitch: 0, roll: 0 });
});

it("keeps a tumbling edge above the ice at the start and end of a flight", () => {
  const geometry = puckGeometry();
  const points = geometry.attributes.position;
  const point = new Vector3();
  let minimum = Infinity;
  for (const z of [0, 0.002, 0.02, 0.07, 0.125, 0.54, 3.1]) {
    for (const vz of [-35, 18]) {
      const puck = { ...shot.puck, z, vx: 0, vy: 0, vz };
      for (let tick = 0; tick < 5; tick += 0.25) {
        const { pitch, spin, roll } = puckAttitude({ puck, tick });
        const rotation = new Euler(pitch, spin, roll, "ZXY");
        for (let i = 0; i < points.count; i++)
          minimum = Math.min(
            minimum,
            puckRestHeight + z + point.fromBufferAttribute(points, i).applyEuler(rotation).y,
          );
      }
    }
  }
  expect(minimum).toBeGreaterThan(0);
  geometry.dispose();
});

it("paints the studio mark and adds a separate depth-tested dot only for distant cameras", () => {
  const ctx = {
    beginPath() {},
    arc() {},
    stroke() {},
    fillRect() {},
    moveTo() {},
    lineTo() {},
    fillText: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
  try {
    const { puck, updatePuck } = puckModel();
    expect(ctx.fillText).toHaveBeenCalledWith("BlipIt", 128, 112, 133);
    const [disk, dot] = puck.children;
    const position = new Vector3(0, puckRestHeight, 0);
    const camera = new PerspectiveCamera(45);
    for (const screenHeight of [320, 390, 768, 900]) {
      camera.position.set(0, puckRestHeight, 140);
      updatePuck(shot, position, camera, screenHeight, false, true);
      const pixel = (280 * Math.tan(Math.PI / 8)) / screenHeight;
      expect(dot.visible).toBe(true);
      expect((2 * dot.scale.x) / pixel).toBeCloseTo(3);
      expect(disk.scale.toArray()).toEqual([1, 1, 1]);
      updatePuck(shot, position, camera, screenHeight, false, false);
      expect(dot.visible).toBe(false);
      camera.position.z = 6;
      updatePuck(shot, position, camera, screenHeight, false, true);
      expect(dot.visible).toBe(false);
      expect(disk.scale.toArray()).toEqual([1, 1, 1]);
    }
    recycle(puck);
  } finally {
    vi.unstubAllGlobals();
  }
});
