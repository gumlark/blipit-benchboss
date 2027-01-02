import { BufferGeometry, Float32BufferAttribute, Color, Vector3 } from "three";
import { BONES, type BoneName } from "@blipit/sports-core/stage";
import { along, black, joint, joints, loft, navy, smooth, tint, white, type Suit } from "./shape";
import { shell, neckline, shoulder } from "./sweater";
import garments from "./garments.json";

type Part = keyof typeof garments.near;
const fitted = (near: boolean, name: Part) => {
  const source = garments[near ? "near" : "mid"][name];
  const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  return {
    vertices: new DataView(bytes(source.vertices).buffer),
    indices: new Uint16Array(bytes(source.indices).buffer),
  };
};
const stock = new Map<string, ReturnType<typeof fitted>>();

/** Preserve the folds, hands and bone weights from Legends' Blender garment simulation.
 * Fit the shell over shoulder pads and hip protection, and lower the hem of the sweater. */
function garment(s: Suit, name: Part, mirror = false) {
  const key = name + s.near;
  const data = stock.get(key) ?? fitted(s.near, name);
  stock.set(key, data);
  const { vertices: v, indices } = data;
  const count = v.byteLength / 23;
  const position: number[] = [],
    normals: number[] = [],
    skin: number[] = [],
    weights: number[] = [],
    colors: number[] = [];
  const jersey = name === "jersey",
    trousers = name === "pants_high" || name === "pants";
  const fit = s.official ? 0.1 : s.build,
    size = s.official ? 0 : s.muscle;

  const stripeInk = new Color(s.trim),
    plainInk = new Color(0xffffff);
  for (let i = 0; i < count; i++) {
    const off = i * 23;
    const axis = (j: number) =>
      v.getInt16(off + 2 * j, true) / 10000 +
      (v.getInt8(off + 9 + j) * fit) / 1200 +
      (v.getInt8(off + 12 + j) * size) / 1200;
    let x = axis(0),
      y = axis(1),
      z = axis(2);
    const nx = v.getInt8(off + 6) / 127,
      ny = v.getInt8(off + 7) / 127,
      nz = v.getInt8(off + 8) / 127;
    let shade = 1;
    if (jersey) {
      // Officials retain the fitted striped shirt and shorter waist.
      const collar = smooth((y - 1.465) / 0.102);
      const width = 0.045 * (1 - collar * (1 - smooth((Math.abs(x) - 0.07) / 0.095)));
      x *= 1 + width * (1 - 0.67 * smooth((Math.abs(x) - 0.18) / 0.2));
      z = (z - 0.035) * (1 + width * 1.06) + 0.035;
      const lower = smooth((1.275 - y) / 0.245);
      y -= lower * 0.02;
      x *= 1 + 0.105 * lower;
      z += 0.018 * lower * (z > 0 ? 1 : -1);
      shade = 0.89 + ny * 0.23 + (nz > 0 ? 0.035 : 0) - 0.15 * lower;
    } else if (trousers) {
      const hip = smooth((y - 0.72) / 0.23);
      if (!s.official) {
        x = x * (1.115 - 0.138 * hip);
        z = (z - 0.02) * (z > 0.02 ? 0.86 : 1.28 - 0.3 * hip) + 0.02;
        y = 0.868 + (y - 0.868) * (y < 0.868 ? 0.43 : 0.9);
      }
      shade = 0.96 + ny * 0.22 - hip * 0.21;
    } else if (name === "collar") {
      x *= 1.08;
      z *= 1.07;
    }
    position.push(mirror ? -x : x, y, z);
    normals.push(mirror ? -nx : nx, ny, nz);
    const seam =
      trousers && !s.official && Math.abs(x) > 0.216 && Math.abs(z - 0.02) < 0.025 && y < 0.878;
    const tint = seam ? stripeInk : plainInk;
    colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    // The waistband stays inside the sweater. Blend into the moving thigh
    // below it instead of lifting the entire pad on the forward stride.
    if (name === "pants_high") {
      const belt = smooth((y - 0.69) / 0.205);
      const left = smooth((x + 0.052) / 0.104);
      skin.push(BONES.indexOf("pelvis"), BONES.indexOf("thigh_l"), BONES.indexOf("thigh_r"), 0);
      weights.push(belt, (1 - belt) * left, (1 - belt) * (1 - left), 0);
      continue;
    }
    for (let j = 0; j < 4; j++) {
      const b = BONES[v.getUint8(off + 15 + j)];
      const label = (mirror ? b.replace(/_l$/, "_r") : b) as BoneName;
      skin.push(BONES.indexOf(label));
      weights.push(v.getUint8(off + 19 + j) / 255);
    }
  }
  const g = new BufferGeometry();
  if (jersey) {
    // Assign a separate projection on the front and back, splitting only along side seams.
    const projected = new Map<number, number>(),
      uv: number[] = [],
      order: number[] = [];
    for (let j = 0; j < indices.length; j += 3) {
      const front = [0, 1, 2].reduce((sum, k) => sum + position[indices[j + k] * 3 + 2], 0) > 0.087;
      for (let k = 0; k < 3; k++) {
        let i = indices[j + k];
        const x = position[3 * i],
          y = position[3 * i + 1],
          z = position[3 * i + 2];
        if (z > 0.029 !== front) {
          if (!projected.has(i)) {
            const copy = position.length / 3;
            projected.set(i, copy);
            for (const a of [position, normals, colors]) a.push(...a.slice(i * 3, i * 3 + 3));
            for (const a of [skin, weights]) a.push(...a.slice(i * 4, i * 4 + 4));
          }
          i = projected.get(i)!;
        }
        const out = smooth((Math.abs(x) - 0.206) / 0.075) * smooth((y - 1.215) / 0.09);
        const wide =
          (1 - out) * Math.min(0.238, Math.max(-0.238, x / 1.16)) +
          out * Math.sign(x) * (0.25 - 0.48 * Math.abs(z - 0.029));
        uv[2 * i] = (front ? 0.25 : 0.75) + (front ? wide : -wide);
        uv[2 * i + 1] = Math.min(0.995, Math.max(0.072, 0.078 + (y - 0.84) * 1.22));
        order.push(i);
      }
    }
    g.setIndex(order);
    g.setAttribute(
      "uv",
      new Float32BufferAttribute(
        Array.from({ length: (position.length * 2) / 3 }, (_, i) => uv[i] ?? 0.01),
        2,
      ),
    );
  } else {
    const order = Array.from(indices);
    if (mirror)
      for (let j = 0; j < order.length; j += 3) [order[j], order[j + 1]] = [order[j + 1], order[j]];
    g.setIndex(order);
  }
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  g.setAttribute("skinIndex", new Float32BufferAttribute(skin, 4));
  g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return g;
}

export function uniform(s: Suit) {
  const { w, official, base, accent, trim, team } = s;
  w.add(garment(s, official ? "pants" : "pants_high"), "pelvis", s.trousers);
  w.add(official ? garment(s, "jersey") : shell(s), "spine_03", 0xffffff, { mapped: true });
  w.add(official ? garment(s, "collar") : neckline(s), "neck_01", official ? black : trim);
  // The collar sits below the jaw. Keep the upper rings inside the scan
  // even on narrow faces, so a turn cannot expose a patch on the cheek.
  const neck = loft(
    [
      [1.519, 0.076, 0.071, 0.018, 0, 0.5],
      [1.554, 0.074, 0.074, 0.018, 0, 0.62],
      [1.57, 0.066, 0.072, 0.019, 0, 0.66],
      [1.59, 0.055, 0.07, 0.021, 0, 0.71],
      [1.621, 0.051, 0.067, 0.025, 0, 0.74],
      [1.657, 0.05, 0.065, 0.032, 0, 0.76],
    ],
    s.near ? 24 : 12,
  );
  // The taper above the throat is hidden. Smooth its upward normals into
  // the visible neck to keep the overhead light from drawing a bright ring.
  const normals = neck.attributes.normal;
  const n = new Vector3();
  for (let i = 0; i < normals.count; i++) {
    n.fromBufferAttribute(normals, i);
    n.y *= 0.12;
    n.normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
  }
  joints(neck, "neck_01", "head", (v) => smooth((v.y - 1.548) / 0.108));
  w.add(neck, "neck_01", s.p.skin);
  // Conceal the underlayer between the cut neck, the collar and the scanned face.
  w.add(
    loft(
      [
        [1.472, 0.095, 0.085, 0.02],
        [1.525, 0.107, 0.098, 0.02],
        [1.563, 0.089, 0.086, 0.024],
      ],
      16,
    ),
    "neck_01",
    navy,
  );
  for (const side of ["l", "r"] as const) {
    if (!official) shoulder(s, side);
    const upper = ("upperarm_" + side) as BoneName,
      lower = ("lowerarm_" + side) as BoneName;
    const elbow = joint(lower),
      wrist = joint(("hand_" + side) as BoneName);
    const size = (official ? 0.78 : s.goalie ? 1.12 : 1) * (1 + 0.07 * s.build + 0.03 * s.muscle);
    const skater = !official && !s.goalie;
    const start = joint(upper).lerp(elbow, 0.42);
    const ends = s.near ? 16 : 10;
    const panels: [number, number, number, string, number][] = [
      [0, 0.074, 0.076, base, 0.6],
      [0.1, 0.086, 0.087, base, 0.86],
      [0.26, 0.093, 0.094, base, 1],
      [0.32, 0.09, 0.092, base, 1],
      [0.36, 0.092, 0.098, base, 0.8],
      [0.42, 0.095, 0.102, base, 1],
      [0.5, 0.099, 0.096, base, 0.92],
      [0.515, 0.098, 0.095, accent, 1],
      [0.572, 0.096, 0.094, accent, 1],
      [0.585, 0.096, 0.092, trim, 1],
      [0.689, 0.091, 0.089, trim, 0.96],
      [0.701, 0.09, 0.087, accent, 1],
      [0.732, 0.087, 0.085, accent, 1],
      [0.745, 0.086, 0.084, base, 1],
      [0.84, 0.081, 0.083, base, 0.84],
      ...(skater
        ? ([
            [0.855, 0.08, 0.081, base, 0.64],
            [0.869, 0.077, 0.079, base, 1],
          ] as [number, number, number, string, number][])
        : []),
      skater ? [0.89, 0.061, 0.063, base, 1] : [0.92, 0.068, 0.071, base, 1],
      !official ? [0.934, 0.047, 0.049, base, 0.7] : [1, 0.059, 0.062, base, 0.7],
    ];
    const flat = (team.sleeves ?? "Bands") !== "Bands" || team.stripes === "Plain";
    const sleeve = loft(
      panels.map(([t, w, d]) => {
        // Keep the padded elbow full, then gather the sweater inside the
        // goalie's fixed-size wrist guard, even on the heaviest builds.
        const tuck = s.goalie ? smooth((t - 0.56) / 0.19) : 0;
        const cuff = tuck * (0.044 - 0.009 * smooth((t - 0.735) / 0.2));
        const blousing = official ? 1 : 1 + 0.12 * (1 - smooth((t - 0.37) / 0.18));
        const loose = size * blousing * (1 - tuck);
        return [t, w * loose + cuff, d * loose + cuff];
      }),
      ends,
      0.93,
      (v, r, angle) => {
        const b = panels[r][0];
        const fold = 1 + (0.017 + 0.022 * Math.sin(Math.PI * b)) * Math.cos(5 * angle + b * 4);
        const crease = official || b > 0.55 ? 1 : 1 + 0.041 * Math.cos(34 * b + 2 * angle);
        v.x *= fold * crease;
        v.z *= fold * crease;
      },
    );
    // Wrap a ring path around the bent elbow, rotating each cross-section along its tangent.
    const attrs = sleeve.attributes.position;
    const axis = new Vector3(0, 1, 0),
      p = new Vector3(),
      q = new Vector3(),
      elbowAt = 0.36;
    for (let j = 0; j < attrs.count; j++) {
      const t = panels[Math.floor(j / ends)][0],
        u = smooth((t - elbowAt + 0.2) / 0.4);
      const rest = start.clone().lerp(elbow, t / elbowAt);
      const forearm = elbow.clone().lerp(wrist, (t - elbowAt) / (1 - elbowAt));
      const center = rest.lerp(forearm, u);
      const tangent = q
        .copy(elbow)
        .sub(start)
        .normalize()
        .lerp(wrist.clone().sub(elbow).normalize(), u)
        .normalize();
      p.fromBufferAttribute(attrs, j);
      p.y = 0;
      const right = axis.clone().cross(tangent).normalize();
      const depth = right.clone().cross(tangent).normalize();
      center.addScaledVector(right, p.x).addScaledVector(depth, p.z);
      attrs.setXYZ(j, center.x, center.y, center.z);
    }
    sleeve.computeVertexNormals();
    joints(sleeve, upper, lower, (_, i) => smooth((panels[Math.floor(i / ends)][0] - 0.16) / 0.4));
    tint(sleeve, (i) => {
      const [t, , , color, luma] = panels[Math.floor(i / ends)];
      if (official)
        return t > 0.2 && t < 0.42 && !s.line ? trim : (i % ends) % 3 === 0 ? white : black;
      return new Color(
        flat || (color === accent && team.stripes !== "Double") ? base : color,
      ).multiplyScalar(luma);
    });
    w.add(sleeve, upper, 0xffffff);
    if (!official) {
      // A fitted dark undersleeve continues beyond the jersey into the
      // glove. Separate end planes avoid flicker at a bent wrist.
      const taper = along(
        loft(
          skater
            ? [
                [0, 0.055, 0.057],
                [1, 0.033, 0.035],
              ]
            : [
                [0, 0.037, 0.038],
                [1, 0.031, 0.032],
              ],
          10,
        ),
        elbow.clone().lerp(wrist, 0.77),
        wrist,
      );
      w.add(taper, lower, navy);
    }
  }
}
export function hands(s: Suit) {
  for (const mirror of [false, true]) {
    for (const part of ["hand", "wrist"] as const)
      s.w.add(garment(s, part, mirror), "hand_l", s.p.skin);
  }
}
