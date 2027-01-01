import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshPhongMaterial,
  Vector3,
  type Object3D,
} from "three";
import { portraitCage } from "./portraitCage";
import type { Player } from "@blipit/league";

type Point = [number, number, number];
type Shade = string | number;
const tau = Math.PI * 2;
const { cos, sin, abs, max } = Math;

// Millimetres relative to the Rocketbox head joint. One opaque batch for the
// shell, chinstrap, vent insets, edge trim, ear guards and mask hardware.
class Shell {
  xyz: number[] = [];
  rgb: number[] = [];
  tri: number[] = [];
  sheet(rows: number, cols: number, color: Shade, point: (i: number, j: number) => Point) {
    const c = new Color(color);
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const [x, y, z] = point(i, j);
        const n = this.xyz.length / 3;
        this.xyz.push(x / 1000, y / 1000, z / 1000);
        this.rgb.push(c.r, c.g, c.b);
        if (i && j) this.tri.push(n - cols - 2, n - cols - 1, n, n - cols - 2, n, n - 1);
      }
  }
  wire(color: Shade, radius: number, points: Point[], sides = 5) {
    const centers = points.map((p) => new Vector3(...p));
    let normal = new Vector3(0, 0, 1);
    const rings = centers.map((p, i) => {
      const axis = centers[Math.min(i + 1, points.length - 1)]
        .clone()
        .sub(centers[max(0, i - 1)])
        .normalize();
      if (abs(normal.dot(axis)) > 0.97) normal.set(0, 1, 0);
      const lateral = axis.clone().cross(normal).normalize();
      normal = lateral.clone().cross(axis);
      return { p, lateral, normal };
    });
    this.sheet(points.length - 1, sides, color, (i, j) => {
      const a = (tau * j) / sides,
        { p, lateral, normal } = rings[i];
      return p
        .clone()
        .addScaledVector(normal, cos(a) * radius)
        .addScaledVector(lateral, sin(a) * radius)
        .toArray();
    });
  }
  mesh(alpha = 1) {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
    g.setIndex(this.tri);
    g.computeVertexNormals();
    const clear = alpha < 1;
    return new Mesh(
      g,
      new MeshPhongMaterial({
        vertexColors: true,
        side: DoubleSide,
        specular: clear ? 0xeffaff : 0x4a525e,
        shininess: clear ? 100 : 54,
        transparent: clear,
        depthWrite: !clear,
        opacity: alpha,
      }),
    );
  }
}
const arc = (count: number, at: (fraction: number) => Point) =>
  Array.from({ length: count + 1 }, (_, i) => at(i / count));

export function helmet(
  head: Object3D,
  p: Player,
  color: string,
  trim: string,
  goalie: boolean,
  official: boolean,
  portrait: boolean,
) {
  let protector: Mesh | undefined;
  const shell = new Shell(),
    n = portrait ? 64 : 32;
  const charcoal = 0x141e2a,
    steel = 0xd2d8dd;
  // Horizontal shell sections, not an ellipsoid. The brow and nape end at
  // different heights. The occipital guard tucks in to follow the neck.
  const profile = [
    [0, 109, 136, 133],
    [0.055, 113, 144, 139],
    [0.16, 116, 151, 143],
    [0.25, 117, 151, 145],
    [0.3, 120, 154, 149],
    [0.44, 121, 151, 151],
    [0.53, 118, 146, 147],
    [0.63, 113, 135, 140],
    [0.73, 101, 116, 125],
    [0.83, 84, 92, 102],
    [0.91, 64, 69, 75],
    [0.97, 39, 43, 49],
    [1, 0, 0, 0],
  ];
  const rim = (a: number) => {
    if (goalie) return -19 + 64 * max(0, cos(a));
    const t = Math.acos(cos(a));
    if (t < 1.08) return 48 - 9 * t;
    if (t < 1.85) return 38 + 5 * sin((t - 1.08) * 4);
    if (t < 2.23) return 38 - (t - 1.85) * 189;
    return -34 + 7 * max(0, -cos(a)) ** 6;
  };
  const crown = (a: number, h: number, out = 0): Point => {
    const j = profile.findIndex((p) => p[0] >= h),
      lo = profile[max(0, j - 1)],
      hi = profile[j < 0 ? profile.length - 1 : j];
    const t = (h - lo[0]) / max(1e-6, hi[0] - lo[0]);
    const r = (i: number) => lo[i] + (hi[i] - lo[i]) * t;
    const z = cos(a),
      x = sin(a);
    const width = r(1);
    const level = 45 + (174 - 45) * h + (rim(a) - 45) * (1 - h) ** 2.2;
    const curvature = max(0, h - 0.4) * 1.65;
    return [x * (width + out), level + out * curvature, z * ((z > 0 ? r(3) : r(2)) + out) - 6 * h];
  };
  shell.sheet(profile.length - 1, n, color, (i, j) => crown((tau * j) / n, profile[i][0]));
  shell.sheet(2, n, charcoal, (i, j) => {
    const [x, y, z] = crown((tau * j) / n, 0, i === 2 ? -12 : 0);
    return [x, y + (i === 0 ? 2 : -5), z];
  });
  const plate = (
    center: number,
    left: number,
    right: number,
    low: number,
    high: number,
    ink: Shade,
    out: number,
    skew = 0,
  ) => {
    const cols = Math.ceil((right - left) * 10);
    shell.sheet(2, cols, ink, (i, j) =>
      crown(
        center + left + ((right - left) * j) / cols + (skew * i) / 2,
        low + ((high - low) * i) / 2,
        out,
      ),
    );
  };
  const rear = Math.PI,
    carbon = new Color(color).multiplyScalar(0.52).getHex();
  const light = new Color(color);
  const print = light.r + light.g + light.b > 1.54 ? charcoal : 0xf1f5fb;
  for (const k of [-1, 1]) {
    // Two molded tracks run back over the crown. Cut slots cross both tracks.
    for (const center of [0, rear]) {
      shell.sheet(10, 4, goalie ? trim : color, (i, j) => {
        const h = 0.34 + 0.061 * i;
        return crown(
          center + k * (0.31 + 0.046 * j + 0.0029 * i * i),
          h,
          [0.4, 4.4, 5.1, 4.3, 0.3][j],
        );
      });
      for (const y of [0.58, 0.755, 0.864]) {
        const shift = y > 0.8 ? 0.042 : 0;
        plate(
          center,
          k * (0.253 + shift) - 0.05,
          k * (0.253 + shift) + 0.05,
          y,
          y + 0.098,
          charcoal,
          4,
          k * 0.025,
        );
      }
    }
    // Recessed side vents and the lock that joins the two halves of the shell.
    for (const a of [0.62, 1.02, 1.73, 2.24]) {
      const mid = k * a;
      plate(mid, -0.135, 0.135, 0.175, 0.243, charcoal, 3, k * 0.044);
      plate(mid, -0.126, 0.126, 0.356, 0.427, charcoal, 3.5, k * 0.057);
    }
    plate(k * 1.46, -0.126, 0.126, 0.17, 0.51, carbon, 3);
    plate(k * 1.46, -0.113, 0.113, 0.211, 0.456, color, 6);
    plate(k * 1.46, -0.089, 0.089, 0.23, 0.286, charcoal, 7);
    if (!goalie) {
      // Solid side clip in front of a cut-out ear guard.
      shell.sheet(4, 5, color, (i, j) => [
        k * (119 - (j - 1) ** 2 * 0.92 - i * 0.54),
        60 - i * 16 + abs(j - 2.5) * 2,
        60 - j * 9,
      ]);
      const ear = (q: number, r: number): Point => [
        k * (113 + 4 * cos(q)),
        6 + 33 * cos(q) * r,
        -13 + 31 * sin(q) * r,
      ];
      shell.sheet(2, 16, carbon, (i, j) => ear((tau * j) / 16, 0.67 + i * 0.16));
      shell.wire(official ? charcoal : steel, 4.6, [
        [k * 115, 17, 31],
        [k * 105, -43, 24],
        [k * 66, -89, 48],
        [k * 36, -102, 68],
        [0, -107, 86],
      ]);
      shell.wire(charcoal, 4, [
        [k * 85, -13, -88],
        [k * 111, -35, -17],
        [k * 105, -43, 24],
      ]);
    } else {
      // Goalie backplate floats on two harness bands behind the cage.
      for (const y of [0.12, 0.58]) plate(k * 2.42, -0.77, 0.77, y, y + 0.075, steel, 7, k * 0.04);
    }
    for (const y of [13, 31])
      shell.wire(
        steel,
        4.1,
        [
          [k * 115, y, 32],
          [k * 122, y, 32],
        ],
        8,
      );
    plate(rear + k * 0.51, -0.131, 0.131, 0.124, 0.172, charcoal, 2.8, k * 0.03);
    plate(rear + k * 0.785, -0.071, 0.071, 0.04, 0.126, print, 3);
    plate(rear + k * 0.785, -0.047, 0.047, 0.054, 0.113, trim, 4);
  }
  // Adjustable nape with a central thumb tab, a contrasting lower seal,
  // and a raised player number legible from the rear spectator camera.
  plate(rear, -0.75, 0.75, 0.221, 0.282, carbon, 3);
  plate(rear, -0.275, 0.275, 0.098, 0.232, carbon, 6);
  plate(rear, -0.235, 0.235, 0.132, 0.213, charcoal, 7.5);
  for (let i = -3; i <= 3; i++) plate(rear + i * 0.052, -0.009, 0.009, 0.141, 0.2, steel, 8.5);
  plate(0, -0.245, 0.245, 0.34, 0.369, trim, 4);
  const digits = String(p.number);
  for (const [index, char] of [...digits].entries()) {
    const mask = [119, 36, 93, 109, 46, 107, 123, 37, 127, 111][Number(char)];
    const x = (index - (digits.length - 1) / 2) * 0.177;
    const mark = (n: number, l: number, b: number, w: number, h: number) => {
      if (mask & (1 << n)) plate(rear + x, l, l + w, b, b + h, print, 7);
    };
    for (const i of [0, 1, 2]) mark(i * 3, -0.068, 0.536 - 0.101 * i, 0.136, 0.032);
    for (const i of [0, 1]) {
      mark(1 + i * 3, -0.071, 0.45 - i * 0.102, 0.041, 0.092);
      mark(2 + i * 3, 0.03, 0.45 - i * 0.102, 0.041, 0.092);
    }
  }
  if (goalie) {
    if (portrait) {
      for (const path of portraitCage()) shell.wire(steel, 2.9, path, 8);
      // Clear suspended throat protector with a bound lower lip and three ties.
      const shield = new Shell();
      const guard = (u: number, v: number): Point => [
        142 * sin(u),
        -107 - 73 * v + 54 * u * u,
        (168 + 21 * v) * cos(u) + 9,
      ];
      shield.sheet(6, 32, 0xafdafa, (i, j) => guard((j - 16) * 0.07, i / 6));
      for (const v of [0, 1])
        shield.wire(
          0xf2fcff,
          2.6,
          arc(32, (t) => guard((t - 0.5) * 2.24, v)),
        );
      for (const side of [-1, 0, 1]) {
        shell.wire(charcoal, 2.3, [
          [side * 111, side ? -27 : -82, side ? 103 : 170],
          guard(side * 0.94, 0.12),
        ]);
      }
      const glass = shield.mesh(0.26);
      glass.name = "Throat protector";
      protector = glass;
    }
    // Shell sweeps past the cheeks into a deep tapered chin cup.
    const cage = (t: number, y: number, offset = 0): Point => [
      sin(t) * (121 + offset),
      y,
      cos(t) * (166 + offset) + 5 + y * 0.037,
    ];
    for (const d of [-1, 1]) {
      shell.sheet(6, 10, color, (i, j) => {
        const t = d * (0.84 + j * 0.164 - (0.31 * i) / 6);
        return [sin(t) * (130 - i * 2), 52 - i * 31 + j * i * 1.4, 157 * cos(t) + i * 3];
      });
      shell.sheet(6, 2, trim, (i, j) => cage(d * (0.91 - i * 0.047 + j * 0.084), 42 - i * 26, 6));
      if (portrait) {
        // Clamp the outer rails to the cheek plates.
        for (const y of [39, -73]) {
          const a = d * (y > 0 ? 0.94 : 0.78);
          shell.wire(charcoal, 7, [cage(a, y, 2), cage(a, y, 9)], 12);
          shell.wire(steel, 4, [cage(a, y, 8), cage(a, y, 11)], 8);
        }
      }
      if (!portrait)
        for (const x of [0.085, 0.45, 0.77])
          shell.wire(
            steel,
            3.3,
            arc(4, (a) => cage(d * (x + 0.05 * a), 51 - 148 * a)),
          );
    }
    shell.sheet(4, 12, color, (i, j) =>
      cage((j - 6) * 0.177, -85 - 13 * i + abs(j - 6) * 1.4, -i * 6),
    );
    if (!portrait)
      for (const y of [45, -19, -50, -80])
        shell.wire(
          steel,
          3.4,
          arc(12, (f) => cage((f - 0.5) * 2.04, y + 15 * (f - 0.5) ** 2, 2)),
        );
    shell.wire(
      trim,
      4,
      arc(10, (f) => cage((f - 0.5) * 1.8, -102 + 12 * abs(f - 0.5), -4)),
    );
  } else if (p.visor || official) {
    const visor = new Shell();
    const curve = (a: number, d: number): Point => [
      120 * sin(a),
      52 - 65 * d + 5 * d * abs(sin(a)),
      164 * cos(a) - 8 - 3 * d,
    ];
    visor.sheet(3, 18, 0xc6eafb, (i, j) => curve((j - 9) * 0.138, i / 3));
    visor.wire(
      0xf4fdff,
      1.6,
      arc(18, (f) => curve((f - 0.5) * 2.484, 1)),
    );
    const glass = visor.mesh(0.095);
    glass.name = "Curved visor";
    head.add(glass);
  }
  const hard = shell.mesh();
  hard.name = goalie ? "Goalie mask" : "Hockey helmet";
  if (protector) hard.add(protector);
  head.add(hard);
}
