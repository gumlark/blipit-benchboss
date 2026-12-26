import { BoxGeometry, Color, DataTexture, InstancedMesh, Matrix4, PerspectiveCamera } from "three";
import { expect, it } from "vitest";
import { fillSeats } from "./spectators";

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
