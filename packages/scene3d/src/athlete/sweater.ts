import { BONES } from "@blipit/sports-core/stage";
import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import { drape } from "./drape";
import { joint, joints, loft, smooth, type Suit } from "./shape";

// A folded return on the inside of the hem gives the edge thickness
// without capping the opening across the player's legs.
const rows = [
  0.964, 0.923, 0.92, 0.928, 0.951, 0.994, 1.045, 1.086, 1.115, 1.148, 1.183, 1.22, 1.25, 1.286,
  1.33, 1.38, 1.421, 1.455, 1.49, 1.52, 1.54,
];
export function shell(s: Suit) {
  const half = s.near ? 16 : 9;
  const heights = s.near ? rows : rows.filter((_, i) => ![4, 7, 9, 11, 13, 16].includes(i));
  const vertices: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    uv: number[] = [];
  const stride = half + 1;
  for (const back of [false, true]) {
    const offset = vertices.length / 3;
    heights.forEach((h, r) => {
      for (let j = 0; j <= half; j++) {
        const a = Math.PI * (j / half - 0.5);
        const angle = back ? a + Math.PI : a;
        const p = drape(h, angle, s.build, s.muscle, s.goalie);
        const inset = r === 0 ? 0.91 : r === 1 ? 0.963 : 1;
        vertices.push(p.x * inset, p.y, 0.02 + (p.z - 0.02) * inset);
        const shade = r === 0 ? 0.28 : r === 1 ? 0.46 : r === 2 ? 0.75 : r === 3 ? 0.96 : 1;
        colors.push(shade, shade, shade);
        // Opposing panels share the side seam. Keep the sleeve numbers
        // outside the torso print, even on the largest goalie.
        uv.push((back ? 0.75 : 0.25) + 0.193 * Math.sin(a), 0.078 + (h - 0.84) * 1.22);
        if (r && j) {
          const b = offset + r * stride + j;
          indices.push(b - stride - 1, b - stride, b - 1, b - stride, b, b - 1);
        }
      }
    });
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const a = new Vector3(),
    b = new Vector3();
  for (let i = 0; i < heights.length; i++)
    for (const j of [0, half]) {
      const front = i * stride + j,
        back = (i + heights.length) * stride + half - j;
      a.fromBufferAttribute(n, front).add(b.fromBufferAttribute(n, back)).normalize();
      n.setXYZ(front, a.x, a.y, a.z);
      n.setXYZ(back, a.x, a.y, a.z);
    }
  // The hem lifts with the thigh during a stride. Above the waistband
  // distribute the bend across all three vertebrae, independent of arm motion.
  const bones: number[] = [],
    weights: number[] = [];
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i],
      y = vertices[i + 1],
      z = vertices[i + 2];
    if (y < 1.08) {
      const front = smooth((z + 0.055) / 0.195),
        left = smooth((x + 0.08) / 0.16);
      // The centre hangs from the belt when both knees turn out.
      const follow = 0.58 + 0.26 * smooth(Math.abs(x) / 0.18);
      const lift = follow * (1 - smooth((y - 0.91) / 0.17)) * (0.12 + 0.4 * front);
      bones.push(BONES.indexOf("pelvis"), BONES.indexOf("thigh_l"), BONES.indexOf("thigh_r"), 0);
      weights.push(1 - lift, lift * left, lift * (1 - left), 0);
    } else {
      const t = smooth((y - 1.08) / 0.23),
        u = 1 - t;
      bones.push(
        BONES.indexOf("pelvis"),
        BONES.indexOf("spine_01"),
        BONES.indexOf("spine_02"),
        BONES.indexOf("spine_03"),
      );
      weights.push(u ** 3, 3 * t * u * u, 3 * t * t * u, t ** 3);
    }
  }
  g.setAttribute("skinIndex", new Float32BufferAttribute(bones, 4));
  g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  return g;
}

export function neckline(s: Suit) {
  const sides = s.near ? 24 : 14;
  // Outside seam, raised welt, inner facing. V at the front, higher at the nape.
  const collar = loft(
    [
      [1.512, 0.119, 0.109, 0.019, 0, 0.64],
      [1.542, 0.133, 0.116, 0.019, 0, 1],
      [1.555, 0.112, 0.105, 0.019, 0, 1],
      [1.561, 0.109, 0.102, 0.019, 0, 0.88],
      [1.561, 0.098, 0.093, 0.019, 0, 0.65],
      [1.522, 0.098, 0.092, 0.019, 0, 0.4],
    ],
    sides,
    0.9,
    (v, _, angle) => {
      const front = Math.cos(angle);
      v.y -= 0.053 * Math.max(front, 0) ** 5 - 0.01 * Math.max(-front, 0);
    },
  );
  collar.setIndex(Array.from(collar.index!.array.slice(0, 5 * sides * 6)));
  collar.computeVertexNormals();
  joints(collar, "spine_03", "neck_01", (p) => 0.32 * smooth((p.y - 1.505) / 0.055));
  return collar;
}
// Carry the shoulder patch over the arm instead of letting the number
// disappear into the armpit when the player bends an elbow.
export function shoulder(s: Suit, side: "l" | "r") {
  const upper = `upperarm_${side}` as const;
  const start = joint(upper);
  const axis = joint(`lowerarm_${side}`).sub(start).normalize();
  const out = new Vector3(side === "l" ? 1 : -1, 0, 0).projectOnPlane(axis).normalize();
  const tangent = axis.clone().cross(out);
  const size = (s.goalie ? 1.08 : 1) * (1 + 0.046 * s.build + 0.042 * s.muscle);
  const sides = s.near ? 16 : 10;
  const sections = [
    [-0.105, 0.048],
    [-0.077, 0.09],
    [-0.034, 0.115],
    [0.015, 0.122],
    [0.06, 0.12],
    [0.11, 0.115],
    [0.132, 0.106],
    [0.154, 0.111],
    [0.189, 0.087],
  ];
  const point = new Vector3();
  const uv: number[] = [];
  const pad = loft(
    sections.map(([t, r]) => [t, r, r]),
    sides + 1,
    1,
    (v, row, angle) => {
      const a = (angle * (sides + 1)) / sides - Math.PI;
      const t = v.y;
      const outer = Math.cos(a);
      const radius = sections[row][1] * size * (1 + 0.026 * Math.sin(5 * a + 18 * t));
      point
        .copy(start)
        .addScaledVector(axis, t)
        .addScaledVector(out, radius * outer * (outer > 0 ? 1 : 0.76))
        .addScaledVector(tangent, radius * Math.sin(a));
      // Compress the upper crown under the yoke. Keep the lower sleeve free to swing.
      const crown = 1.49 - 0.25 * Math.max(0, Math.abs(point.x) - 0.21);
      if (point.y > crown) point.y = crown + 0.041 * Math.tanh((point.y - crown) / 0.041);
      v.copy(point);
      // The opening below the arm stays clear of the torso. The texture
      // wraps around the outside only, with a seam under the arm.
      uv.push(0.5 - 0.077 * Math.tanh(a), 1 - (125 + 460 * t) / 512);
    },
  );
  // Leave the ends tucked under the yoke and elbow. Omit the degenerate seam strip.
  pad.setIndex(
    Array.from(pad.index!.array)
      .slice(0, (sections.length - 1) * (sides + 1) * 6)
      .filter((_, i) => Math.floor(i / 6) % (sides + 1) !== sides),
  );
  pad.computeVertexNormals();
  pad.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  joints(
    pad,
    "spine_03",
    upper,
    (p, i) =>
      (0.4 + 0.6 * smooth((sections[Math.floor(i / (sides + 1))][0] + 0.105) / 0.14)) *
      (1 - 0.82 * smooth((p.y - 1.445) / 0.085)),
  );
  s.w.add(pad, upper, 0xffffff, { mapped: true });
}
