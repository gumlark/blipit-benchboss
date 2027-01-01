import { BoxGeometry, Color, DataTexture, InstancedMesh, Matrix4, PerspectiveCamera } from "three";
import { expect, it } from "vitest";
import { fillSeats, repairedLevels } from "./spectators";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { wordsFrom } from "./unpack";

function seatsAt(points: [number, number][]) {
  const supporters = points.map(([x, z], i) => ({
    seat: { x, y: 0, z, yaw: 0 },
    cohort: i % 8,
    shirt: new Color("white"),
    h: 3,
  }));
  const crowd = fillSeats(supporters, 2026, {
    build: (_body, tier) => {
      const geometry = new BoxGeometry();
      geometry.name = String(tier);
      return geometry;
    },
    atlas: new DataTexture(),
  });
  const camera = new PerspectiveCamera(60, 1, 1, 500);
  camera.position.set(0, 3, 0);
  function visible(rich = true) {
    crowd.detail(rich, camera);
    const matrix = new Matrix4();
    return crowd.crowd.children
      .flatMap((mesh) => {
        if (!(mesh instanceof InstancedMesh) || !mesh.visible) return [];
        return Array.from({ length: mesh.count }, (_, i) => {
          mesh.getMatrixAt(i, matrix);
          return {
            x: matrix.elements[12],
            z: matrix.elements[14],
            tier: Number(mesh.geometry.name),
          };
        });
      })
      .sort((a, b) => a.x - b.x);
  }
  return { camera, visible };
}

it("rejects behind-camera seats and restores them when turning without translating", () => {
  const { camera, visible } = seatsAt([
    [0, -60],
    [0, 60],
    [62, -60],
  ]);
  expect(visible()).toEqual([{ x: 0, z: -60, tier: 2 }]);
  camera.lookAt(0, 3, 60);
  expect(visible()).toEqual([{ x: 0, z: 60, tier: 2 }]);
  camera.lookAt(60, 3, -60);
  expect(visible()).toEqual([{ x: 62, z: -60, tier: 2 }]);
});

it("includes raised arms at a boundary and responds to a seat zoom or resize", () => {
  const { camera, visible } = seatsAt([
    [0, -100],
    [61, -100],
    [88, -100],
  ]);
  expect(visible().map((f) => f.x)).toEqual([0, 61]);
  camera.fov = 30;
  camera.updateProjectionMatrix();
  expect(visible().map((f) => f.x)).toEqual([0]);
  camera.aspect = 4;
  camera.updateProjectionMatrix();
  expect(visible().map((f) => f.x)).toEqual([0, 61, 88]);
});

it("retains every visible distance tier through a quality toggle and a camera move", () => {
  const { camera, visible } = seatsAt([
    [0, -22],
    [1, -39],
    [2, -100],
  ]);
  expect(visible().map((f) => f.tier)).toEqual([0, 1, 2]);
  expect(visible(false).map((f) => f.tier)).toEqual([1, 2, 3]);
  camera.position.z = -88;
  expect(visible(false)).toEqual([{ x: 2, z: -100, tier: 0 }]);
  camera.position.set(128, 3, -88);
  expect(visible()).toEqual([]);
});
it("preserves skin under telephoto framing, even across the goal line", () => {
  const { camera, visible } = seatsAt([
    [0, -70],
    [1, -126],
  ]);
  expect(visible().map((f) => f.tier)).toEqual([2, 2]);
  camera.fov = 22;
  camera.updateProjectionMatrix();
  expect(visible().map((f) => f.tier)).toEqual([0, 1]);
  expect(visible(false).map((f) => f.tier)).toEqual([1, 2]);
});

it("keeps the distant crowd stitched across UV seams at a mobile triangle budget", () => {
  const read = (name: string) =>
    readFileSync(new URL("../../../../public/people/fans/" + name + ".bin", import.meta.url));
  const b = read("crowd");
  const offset = b.readUInt32LE(4) + 8;
  const bodies = JSON.parse(b.subarray(8, offset).toString()).bodies as {
    lods: { position: number; vertices: number }[];
  }[];
  const counts = bodies.map((b) => b.lods[1].vertices);
  const raw = gunzipSync(b.subarray(offset));
  const data = Uint8Array.from(read("repaired")).buffer;
  const repair = repairedLevels(data, counts)!;
  expect(data.byteLength).toBeLessThan(40000);
  expect(repair.length).toBeGreaterThanOrEqual(15);
  expect(repairedLevels(data.slice(0, -2), counts)).toBeUndefined();
  expect(
    repairedLevels(
      data,
      counts.map((n) => n + 1),
    ),
  ).toBeUndefined();
  for (const [body, tiers] of repair.entries()) {
    const model = bodies[body].lods[1];
    const pos = new Int16Array(wordsFrom(raw, model.position, model.vertices, 4).buffer);
    const key = (v: number) => pos.slice(4 * v, 4 * v + 3).join(",");
    for (const [level, idx] of tiers.entries()) {
      expect(idx.length / 3).toBeLessThanOrEqual(level === 0 ? 220 : 145);
      for (const part of [16, 17]) {
        const edges = new Map<string, number>();
        for (let t = 0; t < idx.length; t += 3) {
          if ((pos[4 * idx[t] + 3] & 31) !== part) continue;
          for (let p = 0; p < 3; p++) {
            const segment = [key(idx[t + p]), key(idx[t + ((p + 1) % 3)])].sort().join("|");
            edges.set(segment, (edges.get(segment) ?? 0) + 1);
          }
        }
        expect(edges.size).toBeGreaterThan(44);
        expect([...edges.values()].filter((n) => n === 1).length).toBeLessThan(28);
      }
    }
  }
});
