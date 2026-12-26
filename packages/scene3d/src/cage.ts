import {
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  MultiplyBlending,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type Scene,
} from "three";

// NHL Official Rules 2025–26, diagram V and Rule 2. Local x is the distance
// behind the line, y is the height and z runs along the crossbar. Units: feet.
const inch = 1 / 12;
const post = ((2 + 3 / 8) * inch) / 2;
const bow = (1.9 * inch) / 2;
const rib = (1.315 * inch) / 2;
const half = 3 + post;
const bar = 4 + post;
const bottom = 40 * inch;
const top = 18 * inch;
const TAU = 2 * Math.PI;
const samples = 56;
const point = (x: number, y: number, z: number) => new Vector3(x, y, z);

// Follow each half-hoop at constant arc length. The base has straight returns
// and 20" bends, while the shallow 39⅜" bow across the roof meets the elbows.
function hoop(u: number, high: boolean, width: number) {
  const depth = high ? top : bottom;
  const r = (high ? 39.375 : 20) * inch;
  const sweep = Math.acos(Math.max(0, 1 - depth / r));
  const flat = width - r * Math.sin(sweep);
  const arc = r * sweep;
  const len = flat + arc + Math.max(0, depth - r);
  const a = Math.abs(2 * u - 1) * len;
  const angle = Math.min(sweep, Math.max(0, (a - flat) / r));
  const x = depth - r * (1 - Math.cos(angle)) - Math.max(0, a - flat - arc);
  const z = Math.min(flat, a) + r * Math.sin(angle);
  return point(Math.max(0, x), high ? 4 : bow, u < 0.5 ? -z : z);
}
export function netPoint(u: number, high: number, width = 3) {
  const lower = hoop(u, false, width);
  const upper = hoop(u, true, width);
  const p = lower.lerp(upper, high);
  // The mesh hangs between the two hoops, sagging away from each post.
  const slack = Math.sin(Math.PI * high) * Math.sin(Math.PI * u);
  p.x += slack * (0.14 + 0.038 * Math.cos(TAU * u * 4));
  p.z *= 1 - slack * 0.036;
  return p;
}
const lowerRail = (u: number) => hoop(u, false, half);
const upperRail = (u: number) => hoop(u, true, half).setY(bar);

// Each object packs a material's tubes and fittings into a single indexed mesh.
// Tube orientation comes from the bend plane so even short returns stay smooth.
class Surface {
  xyz: number[] = [];
  rgb: number[] = [];
  uv: number[] = [];
  indices: number[] = [];
  add(p: Vector3, tint: Color, u: number, v: number, width: number, join: boolean) {
    const b = this.xyz.length / 3;
    this.xyz.push(p.x, p.y, p.z);
    this.rgb.push(tint.r, tint.g, tint.b);
    this.uv.push(u, v);
    if (join) this.indices.push(b - width - 1, b - width, b - 1, b - width, b, b - 1);
  }
  tube(
    path: (u: number) => Vector3,
    axis: Vector3,
    r: number,
    length: number,
    sides: number,
    color: number,
    height = r,
    direction?: (u: number) => Vector3,
  ) {
    const tint = new Color(color);
    const positions = Array.from({ length: length + 1 }, (_, i) => path(i / length));
    let previous = 0;
    for (let i = 0; i <= length; i++) {
      const tangent =
        direction?.(i / length) ??
        positions[Math.min(length, i + 1)]
          .clone()
          .sub(positions[Math.max(i - 1, 0)])
          .normalize();
      const across = tangent.clone().cross(axis).normalize();
      const up = across.clone().cross(tangent).normalize();
      // Reuse seam vertices so the highlight wraps smoothly around a pipe.
      const start = this.xyz.length / 3;
      for (let j = 0; j < sides; j++) {
        const angle = (TAU * j) / sides;
        const p = positions[i]
          .clone()
          .addScaledVector(up, height * Math.cos(angle))
          .addScaledVector(across, r * Math.sin(angle));
        this.add(p, tint, i / length, j / sides, sides, false);
        if (i > 0) {
          const a = start + j,
            b = start + ((j + 1) % sides);
          const c = previous + j,
            d = previous + ((j + 1) % sides);
          this.indices.push(c, d, a, d, b, a);
        }
      }
      previous = start;
      if (height !== r && (i === 0 || i === length)) {
        // Close the ends of the recessed fabric pads.
        const c = this.xyz.length / 3;
        this.add(positions[i], tint, 0, 0, sides, false);
        for (let j = 0; j < sides; j++) {
          const a = start + j,
            b = start + ((j + 1) % sides);
          if (i === 0) this.indices.push(c, b, a);
          else this.indices.push(c, a, b);
        }
      }
    }
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute("color", new Float32BufferAttribute(this.rgb, 3));
    g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.indices);
    g.computeVertexNormals();
    return g;
  }
}
const xAxis = point(1, 0, 0),
  yAxis = point(0, 1, 0),
  zAxis = point(0, 0, 1);
const canvas = 0xfffcf1;
const enamel = 0xeef5ff;
function frame(group: Group) {
  const paint = new Surface(),
    braces = new Surface(),
    trim = new Surface();
  const elbow = 2.65 * inch;
  const red = 0xe31120;
  for (const side of [-1, 1]) {
    paint.tube((u) => point(0, (bar - elbow) * u, side * half), xAxis, post, 1, 20, red);
    paint.tube(
      (u) => {
        const a = (u * Math.PI) / 2;
        return point(0, bar - elbow * (1 - Math.sin(a)), side * (half - elbow * (1 - Math.cos(a))));
      },
      xAxis,
      post,
      8,
      20,
      red,
      post,
      (u) => point(0, Math.cos((u * Math.PI) / 2), -side * Math.sin((u * Math.PI) / 2)),
    );
    // The white tie rails are welded onto the back of the pipes.
    braces.tube(
      (t) => point(post, 0.08 + (bar - elbow - 0.08) * t, side * half),
      xAxis,
      0.017,
      1,
      6,
      enamel,
    );
    for (let j = 0; j < 19; j++) {
      const y = 0.15 + 0.2 * j;
      trim.tube(
        (t) => point(post + 0.012, y + 0.05 * t, side * (half - 0.031 + 0.062 * t)),
        xAxis,
        0.011,
        1,
        5,
        canvas,
      );
    }
  }
  paint.tube((t) => point(0, bar, (2 * t - 1) * (half - elbow)), xAxis, post, 1, 20, red);
  braces.tube((t) => point(post, bar, (2 * t - 1) * (half - elbow)), xAxis, 0.017, 1, 6, enamel);
  braces.tube(upperRail, yAxis, rib, samples, 12, enamel);
  braces.tube(lowerRail, yAxis, bow, samples, 12, enamel);
  // The rear support follows the rake of the net under a white foam sleeve.
  const strut = (t: number) => point(bottom - 0.078 + (top - bottom) * t, bow + (bar - bow) * t, 0);
  braces.tube(strut, zAxis, rib, 1, 10, enamel);
  trim.tube((t) => strut(0.027 + 0.95 * t), zAxis, 0.126, 1, 14, canvas);
  for (const at of [0.035, 0.32, 0.62, 0.957]) {
    trim.tube((t) => strut(at + 0.018 * t), zAxis, 0.133, 1, 14, 0xdce2e3);
  }
  trim.tube((t) => upperRail(0.38 + 0.24 * t), yAxis, 0.095, 12, 10, canvas);
  // Protective nylon skirt on the base, recessed 6" from the inside of
  // each post. A rounded inner pad and laced seam ride above the steel bow.
  const edge = (u: number) => {
    const stop = (0.5 + post) / (2 * (half + bottom - (2 - Math.PI / 2) * 20 * inch));
    return stop + (1 - stop * 2) * u;
  };
  const skirt = (u: number) => {
    const t = edge(u),
      p = lowerRail(t);
    const normal = lowerRail(t + 0.001)
      .sub(lowerRail(t - 0.001))
      .normalize()
      .cross(yAxis);
    return p.addScaledVector(normal, 0.103).setY(0.124);
  };
  trim.tube(skirt, yAxis, 0.163, samples, 14, canvas, 0.121);
  trim.tube((u) => skirt(u).setY(0.236), yAxis, 0.015, samples, 6, 0xcfd7de);
  for (let j = 0; j <= 44; j++) {
    const p = skirt(j / 44);
    trim.tube((t) => point(p.x, 0.238 + 0.012 * t, p.z), xAxis, 0.023, 1, 6, 0x73828c);
    trim.tube(
      (t) => point(p.x + 0.01, 0.25 + 0.043 * t, p.z - 0.008 + 0.039 * t),
      xAxis,
      0.012,
      1,
      5,
      canvas,
    );
  }
  for (const side of [-1, 1]) {
    const p = skirt(side < 0 ? 0 : 1);
    trim.tube(
      (t) => p.clone().addScaledVector(xAxis, 0.04 * t),
      yAxis,
      0.166,
      1,
      10,
      0xeeedf0,
      0.122,
    );
  }
  const parts = [
    ["Regulation mouth", paint, 68, 0xffc4be],
    ["Rear hoops and ties", braces, 42, 0xced9e5],
    ["Padding and laces", trim, 12, 0x30373d],
  ] as const;
  for (const [name, surface, shininess, specular] of parts) {
    const mesh = new Mesh(
      surface.build(),
      new MeshPhongMaterial({ vertexColors: true, shininess, specular, side: DoubleSide }),
    );
    mesh.name = name;
    group.add(mesh);
  }
}
// A seamless diamond repeat with a shaded braid. Mip filtering keeps the fine
// strands from flickering when a seat sees both sides of the goal edge-on.
function twine(diameter: number) {
  const size = 128;
  const rgba = new Uint8Array(size * size * 4);
  const thickness = diameter / (63.5 + diameter * Math.SQRT2);
  const distance = (n: number) => Math.abs(n - Math.round(n)) / Math.SQRT2;
  for (let i = 0; i < rgba.length; i += 4) {
    const u = (((i / 4) % size) + 0.5) / size,
      v = (Math.floor(i / 4 / size) + 0.5) / size;
    const rising = distance(u + v),
      falling = distance(u - v);
    // Wrap the joining knot around the two cords. Keep the shaded edge
    // colour in transparent texels. Otherwise filtered texels pick up the
    // white background and the entire net vanishes against bright ice.
    const knot = Math.hypot(rising, falling) - thickness * 0.94;
    const cord = Math.min(rising, falling) - thickness * 0.5;
    const edge = Math.min(cord, knot) * size;
    const shade = Math.min(1, Math.max(0, 1 + edge / (size * thickness * 0.45)));
    rgba[i] = 255 - 189 * shade;
    rgba[i + 1] = 255 - 166 * shade;
    rgba[i + 2] = 252 - 147 * shade;
    rgba[i + 3] = 255 * Math.max(0, Math.min(1, 1 - edge));
  }
  const texture = new DataTexture(rgba, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
function meshwork(group: Group) {
  const side = new Surface(),
    roof = new Surface(),
    contact = new Surface();
  const height = 16,
    across = 5;
  const step = (63.5 + 5 * Math.SQRT2) / 304.8;
  const topStep = 62 / 304.8;
  const nylon = new Color(0xfffefa);
  const drape = (u: number, t: number) => {
    const p = netPoint(u, t, half);
    const edge = Math.min(1, Math.abs(2 * u - 1) ** 16);
    // Each boundary sits inside its tie rail. The middle can bow under tension.
    p.x += 0.036 + 0.075 * edge + 0.035 * Math.sin(Math.PI * t) * (1 - edge);
    p.y += 0.057 + 0.029 * t;
    return p;
  };
  let run = 0;
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    if (i) run += drape(u, 0.52).distanceTo(drape((i - 1) / samples, 0.52));
    const b = drape(u, 0),
      r = drape(u, 1);
    for (let j = 0; j <= height; j++) {
      const t = j / height;
      const p = drape(u, t);
      const occlusion = 0.86 + 0.14 * Math.sin(Math.PI * t);
      side.add(
        p,
        nylon.clone().multiplyScalar(occlusion),
        run / step,
        (t * b.distanceTo(r)) / step,
        height + 1,
        !!i && !!j,
      );
    }
    // Use independent planar coordinates across the roof, meeting the same
    // edge as the draped wall. No diagonal stretching where the two meet.
    for (let j = 0; j <= across; j++) {
      const t = j / across;
      const p = point(
        0.106 + (r.x - 0.106) * t,
        r.y - 0.037 * Math.sin(t * Math.PI) * Math.sin(u * Math.PI),
        r.z,
      );
      roof.add(p, nylon, p.z / topStep, p.x / topStep, across + 1, !!i && !!j);
    }
    const p = lowerRail(u);
    const acrossBase = lowerRail(Math.min(1, u + 0.001))
      .sub(lowerRail(Math.max(0, u - 0.001)))
      .normalize()
      .cross(yAxis);
    for (let j = 0; j < 5; j++) {
      const offset = (j - 2) * 0.195;
      const shade = new Color([0xffffff, 0xcedce4, 0x607a8b, 0xb7c6d0, 0xffffff][j]);
      contact.add(
        p
          .clone()
          .addScaledVector(acrossBase, 0.054 + offset)
          .setY(0.013),
        shade,
        0,
        0,
        5,
        !!i && !!j,
      );
    }
  }
  for (const [name, surface, diameter] of [
    ["White nylon", side, 5],
    ["Fine roof", roof, 2.2],
  ] as const) {
    const mat = new MeshBasicMaterial({
      map: twine(diameter),
      vertexColors: true,
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      forceSinglePass: true,
    });
    const mesh = new Mesh(surface.build(), mat);
    mesh.name = name;
    group.add(mesh);
  }
  const shade = new Mesh(
    contact.build(),
    new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: MultiplyBlending,
      premultipliedAlpha: true,
      side: DoubleSide,
      depthWrite: false,
      forceSinglePass: true,
    }),
  );
  shade.name = "Ice contact";
  group.add(shade);
}
export function net(scene: Scene, end: number) {
  const group = new Group();
  group.name = "Goal cage";
  group.position.x = 89 * end;
  group.rotation.y = end === 1 ? 0 : Math.PI;
  frame(group);
  meshwork(group);
  scene.add(group);
  return group;
}
