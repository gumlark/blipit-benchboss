import {
  BufferGeometry,
  Float32BufferAttribute,
  Vector3,
  Quaternion,
  Color,
  CatmullRomCurve3,
  TubeGeometry,
  type ColorRepresentation,
} from "three";
import {
  BONES,
  REST_SKELETON,
  type BoneName,
  type Vec3,
  type Wardrobe,
} from "@blipit/sports-core/stage";
import type { Player, Team } from "@blipit/league";

export const black = "#11141a",
  steel = "#8798a5",
  white = "#f4f6fa",
  navy = "#0b1523";
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (v: number) => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
export const vec = (p: Vec3) => new Vector3(...p);
export const joint = (name: BoneName) => vec(REST_SKELETON.bones[name].position);
export type Suit = {
  w: Wardrobe;
  team: Team;
  p: Player;
  base: string;
  trim: string;
  accent: string;
  trousers: string;
  goalie: boolean;
  official: boolean;
  line: boolean;
  near: boolean;
  build: number;
  muscle: number;
};
export type Ring = readonly [
  height: number,
  width: number,
  depth: number,
  forward?: number,
  across?: number,
  shade?: number,
];
const curve = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
export function loft(
  rings: readonly Ring[],
  sides = 12,
  exponent = 1,
  adjust?: (point: Vector3, row: number, angle: number) => void,
) {
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const p = new Vector3();
  rings.forEach(([y, w, d, z = 0, x = 0, shade = 1], r) => {
    for (let i = 0; i < sides; i++) {
      const angle = (i * Math.PI * 2) / sides;
      p.set(x + w * curve(Math.sin(angle), exponent), y, z + d * curve(Math.cos(angle), exponent));
      adjust?.(p, r, angle);
      vertices.push(p.x, p.y, p.z);
      colors.push(shade, shade, shade);
      const a = r * sides + i,
        b = r * sides + ((i + 1) % sides);
      if (r > 0) indices.push(a - sides, b - sides, a, b - sides, b, a);
    }
  });
  const top = (rings.length - 1) * sides;
  for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i, top, top + i, top + i + 1);
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
const up = new Vector3(0, 1, 0);
export const along = (g: BufferGeometry, from: Vector3, to: Vector3) => {
  const delta = to.clone().sub(from);
  return g
    .scale(1, delta.length(), 1)
    .applyQuaternion(new Quaternion().setFromUnitVectors(up, delta.normalize()))
    .translate(from.x, from.y, from.z);
};
export function piping(points: Vec3[], radius: number, detail = 5) {
  return new TubeGeometry(
    new CatmullRomCurve3(points.map(vec)),
    Math.max(2, points.length - 1),
    radius,
    detail,
  );
}
export function joints(
  g: BufferGeometry,
  a: BoneName,
  b: BoneName,
  ratio: (p: Vector3, i: number) => number,
) {
  const attrs = g.attributes.position;
  const indices: number[] = [],
    weights: number[] = [],
    v = new Vector3();
  const pair = [BONES.indexOf(a), BONES.indexOf(b), 0, 0];
  for (let i = 0; i < attrs.count; i++) {
    const f = clamp01(ratio(v.fromBufferAttribute(attrs, i), i));
    weights.push(1 - f, f, 0, 0);
    indices.push(...pair);
  }
  g.setAttribute("skinIndex", new Float32BufferAttribute(indices, 4));
  g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
}
export function tint(g: BufferGeometry, select: (i: number, p: Vector3) => ColorRepresentation) {
  const attrs = g.attributes.position,
    shades = g.attributes.color;
  const colors: number[] = [],
    v = new Vector3(),
    c = new Color();
  for (let i = 0; i < attrs.count; i++) {
    c.set(select(i, v.fromBufferAttribute(attrs, i))).multiplyScalar(shades?.getX(i) ?? 1);
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
}
