import { expect, it } from "vitest";
import {
  Mesh,
  Raycaster,
  Scene,
  Vector3,
  LinearMipmapLinearFilter,
  DoubleSide,
  MeshBasicMaterial,
  DataTexture,
} from "three";
import { net, netPoint } from "./cage";
const point = (x: number, y: number, z: number) => new Vector3(x, y, z);
it("keeps a white braid and shaded edges when the mesh is minified against ice", () => {
  const cage = net(new Scene(), 1);
  for (const name of ["White nylon", "Fine roof"]) {
    const mesh = cage.getObjectByName(name) as Mesh;
    const { data } = ((mesh.material as MeshBasicMaterial).map as DataTexture).image;
    if (!data) throw Error(`Missing ${name} pixels`);
    let white = 0,
      holes = 0,
      dark = 0;
    for (let i = 0; i < data.length; i += 4) {
      const red = Number(data[i]),
        alpha = Number(data[i + 3]);
      if (alpha === 255 && red >= 235) white++;
      if (alpha === 0) holes++;
      if (red < 120) dark++;
    }
    const size = data.length / 4;
    expect(white).toBeGreaterThan(size * 0.005);
    expect(holes / size).toBeGreaterThan(0.65);
    expect(holes / size).toBeLessThan(0.92);
    // Transparent pixels are part of the filtered colour at a distance.
    expect(dark).toBeGreaterThanOrEqual(holes);
  }
});

it("matches the dimensions of the two distinct return hoops and the official center rake", () => {
  expect(netPoint(0.5, 0).x * 12).toBeCloseTo(40);
  expect(netPoint(0.5, 1).x * 12).toBeCloseTo(18);
  expect(netPoint(0.04, 0).z).toBeCloseTo(-3);
  expect(netPoint(0.04, 1).z).toBeGreaterThan(-3);
  expect(netPoint(0.5, 0.5).x).toBeGreaterThan((40 + 18) / 24);
});
for (const end of [-1, 1])
  it("keeps the six by four opening and seated posts at x=" + 89 * end, () => {
    const scene = new Scene();
    const cage = net(scene, end);
    scene.updateMatrixWorld(true);
    const mouth = cage.getObjectByName("Regulation mouth") as Mesh;
    const hit = (h: number, z: number) =>
      new Raycaster(point(86 * end, h, z), point(end, 0, 0), 0, 3.1).intersectObject(mouth).length >
      0;
    for (const side of [-1, 1]) {
      expect(hit(0.002, side * 3.1)).toBe(true);
      expect(hit(2, side * 2.997)).toBe(false);
      expect(hit(2, side * 3.003)).toBe(true);
      expect(hit(2, side * 3.196)).toBe(true);
      expect(hit(2, side * 3.202)).toBe(false);
    }
    expect(hit(4.003, 0)).toBe(true);
    expect(hit(3.997, 0)).toBe(false);
    const behind = new Raycaster(point(85 * end, 2, 0), point(end, 0, 0)).intersectObject(
      cage,
      true,
    );
    expect(behind.length).toBeGreaterThan(0);
    expect(Math.abs(behind[0].point.x)).toBeGreaterThan(91);
    expect(Math.abs(behind[0].point.x)).toBeLessThan(92);
    let count = 0;
    for (const object of cage.children) {
      expect(object).toBeInstanceOf(Mesh);
      const m = object as Mesh;
      const g = m.geometry;
      g.computeBoundingBox();
      count += g.index!.count / 3;
      expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(0);
      if (m.name === "White nylon" || m.name === "Fine roof") {
        const mat = m.material as MeshBasicMaterial;
        expect(g.boundingBox!.min.x).toBeGreaterThan(0);
        expect(mat.map).toBeInstanceOf(DataTexture);
        expect(mat.map!.generateMipmaps).toBe(true);
        expect(mat.map!.minFilter).toBe(LinearMipmapLinearFilter);
        expect(mat.side).toBe(DoubleSide);
        expect(mat.depthWrite).toBe(false);
      }
    }
    expect(cage.children.length).toBeLessThanOrEqual(6);
    expect(count).toBeLessThan(12000);
  });
