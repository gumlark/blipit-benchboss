import {
  Color,
  Mesh,
  MeshPhongMaterial,
  Vector3,
  Matrix4,
  BufferGeometry,
  Float32BufferAttribute,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { jointsOf, type BodyPose, type BoneName, type Vec3 } from "@blipit/sports-core/stage";
import { butterflyPad } from "./goalie";
import {
  black,
  white,
  steel,
  navy,
  joint,
  joints,
  loft,
  piping,
  smooth,
  tint,
  type Suit,
  type Ring,
} from "./shape";

// Longitudinal profile in metres. The two running edges reach 67 mm
// below the sole under the ankle, then turn up towards the toe and heel.
const rocker = [
  [-0.105, 0.034, 0.038],
  [-0.096, 0.035, 0.051],
  [-0.078, 0.038, 0.061],
  [-0.05, 0.038, 0.065],
  [0, 0.038, 0.067],
  [0.075, 0.038, 0.067],
  [0.124, 0.038, 0.065],
  [0.15, 0.038, 0.061],
  [0.173, 0.038, 0.053],
  [0.19, 0.033, 0.042],
  [0.196, 0.031, 0.034],
] as const;

function runner() {
  // A hollow grind leaves two parallel edges 3 mm apart. The darker
  // steel below the white holder stays distinct against bright ice.
  const rings: Ring[] = rocker.map(([along]) => [along, 0, 0]);
  const blade = loft(rings, 7, 1, (v, row, angle) => {
    const [, top, edge] = rocker[row];
    const i = Math.round((angle * 7) / (2 * Math.PI));
    v.x = i === 0 ? 0 : i <= 3 ? 0.0015 : -0.0015;
    v.z = [edge - 0.00009, edge, edge - 0.002, top, top, edge - 0.002, edge][i];
  });
  const bevel = new Color("#90a2b0"),
    side = new Color("#243544"),
    socket = new Color("#101b27");
  const colors = [bevel, bevel, side, socket, socket, side, bevel];
  tint(blade, (i) => colors[i % colors.length]);
  return blade.rotateX(Math.PI / 2);
}

export function legs(s: Suit) {
  for (const k of [-1, 1]) {
    const side = k > 0 ? "l" : "r";
    const thigh = ("thigh_" + side) as BoneName,
      calf = ("calf_" + side) as BoneName,
      ankle = ("foot_" + side) as BoneName;
    const { x, z } = joint(ankle);

    const { w, near, official, team, trim, accent, p } = s;
    const width = 0.93 + 0.08 * s.build + 0.04 * s.muscle;
    const sock = official ? s.trousers : s.base;
    const stripe = team.stripes === "Plain" ? sock : trim;
    const trim2 = team.stripes === "Double" ? accent : sock;
    const bands: [number, number, number, string, number][] = [
      [0.128, 0.06, 0.061, sock, 0.55],
      [0.164, 0.071, 0.068, sock, 0.6],
      [0.213, 0.076, 0.071, sock, 0.8],
      [0.245, 0.083, 0.078, sock, 1.03],
      [0.254, 0.08, 0.075, sock, 0.89],
      [0.298, 0.084, 0.082, sock, 1],
      [0.301, 0.084, 0.083, trim2, 1],
      [0.321, 0.085, 0.085, trim2, 1],
      [0.324, 0.086, 0.086, sock, 0.97],
      [0.333, 0.086, 0.087, sock, 0.91],
      [0.336, 0.087, 0.088, stripe, 0.96],
      [0.385, 0.091, 0.095, stripe, 1],
      [0.388, 0.091, 0.095, sock, 1],
      [0.398, 0.09, 0.095, sock, 1],
      [0.401, 0.09, 0.096, trim2, 1],
      [0.421, 0.09, 0.094, trim2, 1],
      [0.424, 0.09, 0.093, sock, 1],
      [0.448, 0.091, 0.091, sock, 0.9],
      [0.462, 0.089, 0.089, sock, 0.76],
      [0.493, 0.093, 0.098, sock, 0.96],
      [0.561, 0.094, 0.109, sock, 1],
      [0.602, 0.096, 0.101, sock, 0.87],
      [0.643, 0.095, 0.092, sock, 0.68],
      [0.731, 0.086, 0.091, sock, 0.48],
    ];
    if (!official) {
      const sides = near ? 16 : 9;
      const cut = s.build * 0.012;
      const breezers = loft(
        [
          [0.606, 0.096 + cut, 0.105, 0.022, k * 0.15, 0.62],
          [0.617, 0.113 + cut, 0.123, 0.022, k * 0.147, 0.96],
          [0.634, 0.114 + cut, 0.122, 0.022, k * 0.146, 0.86],
          [0.676, 0.114 + cut, 0.127, 0.019, k * 0.14, 1],
          [0.748, 0.117 + cut, 0.126, 0.016, k * 0.131, 0.89],
          [0.827, 0.103 + cut, 0.109, 0.012, k * 0.125, 0.7],
        ],
        sides,
        0.79,
        (v, r, a) => {
          v.y += Math.sin(a) * k * 0.014 + Math.cos(3 * a + r) * 0.004;
        },
      );
      w.add(breezers, thigh, s.trousers);
      if (team.stripes !== "Plain") {
        w.add(
          piping(
            [
              [k * (0.262 + cut), 0.632, 0.014],
              [k * (0.258 + cut), 0.677, 0.009],
              [k * (0.254 + cut), 0.747, 0.003],
              [k * (0.234 + cut), 0.827, 0],
            ],
            0.007,
          ),
          thigh,
          trim,
        );
      }
      const shape = loft(
        bands.map(([y, w, d]) => [
          y,
          w * width,
          d * width,
          0.025 + 0.015 * smooth((y - 0.46) / 0.13),
          k * (0.218 - 0.115 * y),
        ]),
        sides,
        0.91,
        (v, i, a) => {
          if (i < 7) v.y += 0.005 * Math.sin(a * 2 + v.y * 30);
        },
      );
      tint(shape, (i) => {
        const [, , , color, f] = bands[Math.floor(i / sides)];
        return new Color(color).multiplyScalar(f);
      });
      joints(shape, calf, thigh, (v) => smooth((v.y - 0.49) / 0.134));
      w.add(shape, calf, 0xffffff);
    }
    // A skate wraps the lower shin, with a rigid toe box and a high tendon guard.
    const boot = (rings: Ring[], c: string, sides = near ? 16 : 10) =>
      w.add(loft(rings, sides, 0.68).translate(x, 0, z), ankle, c);
    boot(
      [
        [-0.007, 0.06, 0.146, 0.047],
        [0.003, 0.072, 0.152, 0.048],
        [0.024, 0.073, 0.153, 0.049],
      ],
      steel,
    );
    boot(
      [
        [0.011, 0.073, 0.159, 0.047],
        [0.036, 0.077, 0.16, 0.049],
        [0.064, 0.077, 0.149, 0.043],
        [0.09, 0.07, 0.126, 0.024],
        [0.119, 0.069, 0.099, 0.006],
        [0.15, 0.074, 0.089, -0.002],
        [0.184, 0.076, 0.084, -0.008],
        [0.204, 0.068, 0.06, -0.031],
        [0.229, 0.056, 0.037, -0.05],
      ],
      black,
    );
    boot(
      [
        [0.02, 0.071, 0.049, 0.162],
        [0.048, 0.075, 0.054, 0.16],
        [0.061, 0.067, 0.05, 0.154],
        [0.076, 0.055, 0.044, 0.147],
      ],
      "#1b222a",
    );
    boot(
      [
        [0.065, 0.048, 0.041, 0.126],
        [0.113, 0.044, 0.036, 0.083],
        [0.167, 0.048, 0.03, 0.071],
        [0.192, 0.038, 0.026, 0.069],
      ],
      "#363e49",
    );
    if (near && !official) {
      // Reinforced eye stays, heel counter and the seams of the toe cap.
      for (const side of [-1, 1]) {
        // Flat leather bindings lie on the boot. Only their outer face
        // is visible, so use two triangles per segment instead of tubes.
        const seam = (points: Vec3[], width: number, color: string) => {
          const g = new BufferGeometry(),
            vertices: number[] = [],
            triangles: number[] = [];
          points.forEach(([dx, y, dz], i) => {
            const n = i * 2;
            const normal = new Vector3((side * dx) / 0.075, 0.27, (dz - 0.045) / 0.16).normalize();
            const tangent = new Vector3(...points[Math.min(points.length - 1, i + 1)]).sub(
              new Vector3(...points[Math.max(0, i - 1)]),
            );
            tangent.x *= side;
            const across = normal.cross(tangent).normalize().multiplyScalar(width);
            for (const sign of [-1, 1])
              vertices.push(
                x + side * dx + sign * across.x,
                y + sign * across.y,
                z + dz + sign * across.z,
              );
            if (i) triangles.push(n - 2, n, n - 1, n - 1, n, n + 1);
          });
          g.setAttribute("position", new Float32BufferAttribute(vertices, 3));
          g.setIndex(triangles);
          g.computeVertexNormals();
          w.add(g, ankle, color);
        };
        seam(
          [
            [0.055, 0.068, 0.161],
            [0.054, 0.103, 0.127],
            [0.054, 0.146, 0.089],
            [0.055, 0.18, 0.067],
          ],
          0.008,
          "#263649",
        );
        seam(
          [
            [0.073, 0.044, 0.112],
            [0.077, 0.05, 0.043],
            [0.072, 0.064, -0.055],
            [0.052, 0.102, -0.088],
            [0.024, 0.145, -0.091],
          ],
          0.004,
          "#485669",
        );
        seam(
          [
            [0.072, 0.041, 0.16],
            [0.063, 0.056, 0.175],
            [0.044, 0.066, 0.186],
            [0, 0.072, 0.194],
          ],
          0.0025,
          black,
        );
      }
    }
    const offsets = near ? 7 : 4;
    for (let j = 0; j < offsets; j++) {
      const y = 0.077 + j * (0.096 / offsets),
        depth = z + 0.158 - 0.059 * Math.min(1, j / (offsets * 0.73));
      const laces: Vec3[] = [
        [x - 0.043, y, depth - 0.01],
        [x, y + 0.006, depth + 0.005],
        [x + 0.043, y + 0.012, depth - 0.01],
      ];
      w.add(piping(laces, near ? 0.0036 : 0.005, 4), ankle, p.skateLaces ?? white);
      if (near)
        w.add(
          piping(
            [
              [x + 0.042, y, depth - 0.01],
              [x, y + 0.006, depth + 0.003],
              [x - 0.042, y + 0.012, depth - 0.011],
            ],
            0.0036,
            4,
          ),
          ankle,
          p.skateLaces ?? white,
        );
    }
    w.add(
      piping(
        [
          [x + k * 0.075, 0.035, z - 0.059],
          [x + k * 0.075, 0.081, z + 0.018],
          [x + k * 0.071, 0.096, z + 0.085],
        ],
        0.006,
        5,
      ),
      ankle,
      steel,
    );
    for (const fore of [-0.055, 0.119]) {
      boot(
        [
          [-0.047, 0.013, 0.031, fore, 0, s.goalie ? 1 : 0.25],
          [-0.026, 0.024, 0.032, fore, 0, s.goalie ? 1 : 0.8],
          [-0.004, 0.051, 0.049, fore],
          [0.007, 0.056, 0.051, fore],
        ],
        white,
        s.goalie ? undefined : near ? 12 : 8,
      );
    }
    if (!s.goalie) {
      boot(
        [
          [-0.047, 0.009, 0.133, 0.043, 0, 0.06],
          [-0.043, 0.014, 0.14, 0.043, 0, 0.16],
          [-0.04, 0.016, 0.141, 0.043, 0, 0.7],
          [-0.032, 0.014, 0.136, 0.043],
        ],
        white,
        8,
      );
      w.add(runner().translate(x, 0, z), ankle, 0xffffff);
      continue;
    }
    boot(
      [
        [-0.051, 0.012, 0.134, 0.043],
        [-0.043, 0.016, 0.141, 0.043],
        [-0.037, 0.014, 0.136, 0.043],
      ],
      white,
    );
    const blade = loft(
      [
        [-0.105, 0.005, 0.004, 0.038],
        [-0.091, 0.006, 0.016, 0.049],
        [-0.064, 0.006, 0.014, 0.053],
        [0.152, 0.006, 0.014, 0.053],
        [0.18, 0.005, 0.011, 0.047],
        [0.196, 0.005, 0.003, 0.033],
      ],
      6,
      0.55,
    )
      .rotateX(Math.PI / 2)
      .translate(x, 0, z);
    w.add(blade, ankle, "#697581");
  }
}

// Pads loosely strap to the leg. They rotate independently of the shin to
// stay square to the shooter and roll onto their inside edges in a butterfly.
export function keeperPads(s: Pick<Suit, "p" | "team" | "trim" | "near">) {
  const outer = s.p.pads ?? white;
  const material = new MeshPhongMaterial({ vertexColors: true, shininess: 23 });
  const pieces = [-1, 1].map((k) => {
    const shapes: BufferGeometry[] = [];
    const join = (rings: Ring[], color: string, curve = 0.34) => {
      const g = loft(rings, s.near ? 16 : 12, curve);
      tint(g, () => color);
      shapes.push(g);
    };
    join(
      [
        [0, 0.107, 0.053, 0.062, 0, 0.65],
        [0.02, 0.127, 0.068, 0.068],
        [0.067, 0.134, 0.075, 0.042],
        [0.119, 0.138, 0.075, 0.009],
        [0.176, 0.137, 0.071, 0, 0, 0.92],
        [0.39, 0.136, 0.069, 0],
        [0.505, 0.14, 0.074, 0.014],
        [0.617, 0.136, 0.061, 0.009],
        [0.653, 0.13, 0.054, 0.006],
        [0.664, 0.115, 0.044, 0.001, 0, 0.87],
      ],
      outer,
    );
    // Rear landing block, knee cradle and calf wrap. The wider inner
    // landing edge folds down to the ice as the leg rotates out.
    join(
      [
        [0.327, 0.05, 0.026, -0.071, -k * 0.074, 0.68],
        [0.369, 0.064, 0.059, -0.096, -k * 0.071],
        [0.485, 0.063, 0.066, -0.095, -k * 0.071],
        [0.51, 0.049, 0.04, -0.074, -k * 0.071, 0.82],
      ],
      outer,
      0.38,
    );
    join(
      [
        [0.098, 0.041, 0.016, -0.034, k * 0.085, 0.64],
        [0.132, 0.054, 0.053, -0.065, k * 0.076],
        [0.318, 0.05, 0.065, -0.09, k * 0.081],
        [0.368, 0.039, 0.038, -0.065, k * 0.084, 0.72],
      ],
      navy,
      0.48,
    );
    for (const y of [0.165, 0.296, 0.444]) {
      join(
        [
          [y, 0.123, 0.047, -0.101, 0, 0.61],
          [y + 0.005, 0.126, 0.05, -0.101],
          [y + 0.028, 0.122, 0.049, -0.099],
          [y + 0.032, 0.117, 0.046, -0.098, 0, 0.7],
        ],
        navy,
        0.44,
      );
    }
    // Continuous outer roll. Its raised binding follows the kick at
    // the toe and the bend above the knee.
    join(
      [
        [0.016, 0.011, 0.011, 0.109, k * 0.096],
        [0.049, 0.021, 0.022, 0.108, k * 0.105],
        [0.139, 0.019, 0.024, 0.068, k * 0.114],
        [0.294, 0.017, 0.022, 0.064, k * 0.116],
        [0.395, 0.019, 0.022, 0.063, k * 0.116],
        [0.514, 0.02, 0.023, 0.081, k * 0.115],
        [0.618, 0.019, 0.022, 0.061, k * 0.111],
        [0.65, 0.013, 0.013, 0.055, k * 0.105],
      ],
      outer,
      0.52,
    );
    join(
      [
        [0.014, 0.009, 0.012, 0.124, k * 0.091],
        [0.055, 0.012, 0.011, 0.12, k * 0.101],
        [0.142, 0.013, 0.012, 0.081, k * 0.111],
        [0.396, 0.011, 0.013, 0.076, k * 0.116],
        [0.512, 0.013, 0.012, 0.092, k * 0.114],
        [0.646, 0.011, 0.012, 0.061, k * 0.104],
      ],
      s.trim,
      0.51,
    );
    // Swept team-colour leather inlays, tapered as the face folds over
    // the boot. Leave a broad unbroken rebound surface on the shin.
    join(
      [
        [0.018, 0.103, 0.006, 0.135, -0.004 * k, 0.65],
        [0.04, 0.113, 0.009, 0.129, -0.003 * k],
        [0.065, 0.067, 0.007, 0.115, k * 0.037],
        [0.126, 0.018, 0.006, 0.081, k * 0.084],
        [0.2, 0.006, 0.005, 0.07, k * 0.091],
      ],
      s.team.primary,
    );
    join(
      [
        [0.058, 0.088, 0.005, 0.119, -k * 0.029],
        [0.067, 0.077, 0.005, 0.116, -k * 0.039],
        [0.105, 0.01, 0.004, 0.093, -k * 0.105],
      ],
      s.trim,
    );
    join(
      [
        [0.201, 0.006, 0.005, 0.07, k * 0.087],
        [0.314, 0.023, 0.005, 0.069, k * 0.07],
        [0.385, 0.078, 0.007, 0.07, k * 0.017],
        [0.435, 0.103, 0.007, 0.078, -k * 0.008],
        [0.466, 0.052, 0.006, 0.082, -k * 0.058],
        [0.526, 0.006, 0.005, 0.085, -k * 0.105],
      ],
      s.team.primary,
      0.3,
    );
    join(
      [
        [0.333, 0.004, 0.005, 0.069, k * 0.089],
        [0.405, 0.037, 0.007, 0.072, k * 0.055],
        [0.445, 0.074, 0.006, 0.08, k * 0.021],
        [0.48, 0.029, 0.006, 0.085, -k * 0.036],
        [0.502, 0.003, 0.005, 0.088, -k * 0.065],
      ],
      s.trim,
    );
    // Rounded knee rolls lie flush at their seams. No dark bars run
    // across the shin. Binding turns over the thigh rise at the top.
    for (const [y, depth] of [
      [0.488, 0.086],
      [0.539, 0.081],
      [0.59, 0.073],
    ]) {
      join(
        [
          [y - 0.025, 0.098, 0.004, depth - 0.002, -k * 0.009, 0.84],
          [y - 0.016, 0.103, 0.009, depth + 0.001, -k * 0.009],
          [y + 0.013, 0.103, 0.009, depth - 0.002, -k * 0.009],
          [y + 0.024, 0.098, 0.004, depth - 0.003, -k * 0.009, 0.89],
        ],
        outer,
        0.44,
      );
    }
    join(
      [
        [0.614, 0.104, 0.005, 0.071, -k * 0.011],
        [0.63, 0.11, 0.007, 0.067, -k * 0.012],
        [0.645, 0.105, 0.006, 0.06, -k * 0.01],
      ],
      s.team.primary,
    );
    join(
      [
        [0.65, 0.119, 0.05, 0.007, 0, 0.76],
        [0.66, 0.12, 0.05, 0.005],
        [0.665, 0.109, 0.04, 0.005],
      ],
      s.trim,
    );
    if (s.near) {
      // Bound inner edge and raised cross-lacing at the boot break.
      const cord = (path: Vec3[], radius: number, color: string) => {
        const tube = piping(path, radius, 6);
        tube.deleteAttribute("uv");
        tint(tube, () => color);
        shapes.push(tube);
      };
      cord(
        [
          [-k * 0.096, 0.043, 0.128],
          [-k * 0.113, 0.124, 0.073],
          [-k * 0.116, 0.18, 0.06],
          [-k * 0.116, 0.37, 0.059],
          [-k * 0.116, 0.51, 0.078],
          [-k * 0.112, 0.62, 0.061],
        ],
        0.004,
        s.trim,
      );
      for (const sign of [-1, 1]) {
        cord(
          [
            [sign * 0.036, 0.038, 0.138],
            [0, 0.053, 0.132],
            [-sign * 0.036, 0.068, 0.12],
          ],
          0.004,
          s.p.skateLaces ?? white,
        );
      }
    }
    const face = mergeGeometries(shapes);
    for (const g of shapes) g.dispose();
    // Only the toe kick and the long binding can land first. Retain their
    // local coordinates once so every pose uses the actual contact surface.
    const edge: number[] = [];
    const vertices = face.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        y = vertices.getY(i);
      if (y < 0.18 || Math.abs(x) >= 0.135) edge.push(x, y, vertices.getZ(i));
    }
    const mesh = new Mesh(face, material);
    mesh.name = k === 1 ? "Left goalie pad" : "Right goalie pad";
    return { k, mesh, edge };
  });
  const across = new Vector3(),
    length = new Vector3(),
    front = new Vector3(),
    basis = new Matrix4();
  function align(pose: BodyPose, d: number) {
    const j = jointsOf(pose),
      roll = smooth((d - 0.43) / 0.51);
    for (const { k, mesh, edge } of pieces) {
      const knee = k === 1 ? j.calf_l : j.calf_r,
        foot = k === 1 ? j.foot_l : j.foot_r;
      length.fromArray(knee).sub(front.fromArray(foot)).normalize();
      length.x += (-k - length.x) * roll;
      length.y = Math.max(0, length.y * (1 - roll));
      length.z = Math.min(0.48, Math.max(-0.21, length.z)) * (1 - roll) + butterflyPad.slope * roll;
      length.normalize();
      across.set(length.y, -length.x, 0).normalize();
      front.crossVectors(across, length);
      mesh.quaternion.setFromRotationMatrix(basis.makeBasis(across, length, front));
      const ankle = mesh.position;
      let lowest = 0;
      for (let i = 0; i < edge.length; i += 3)
        lowest = Math.min(
          lowest,
          edge[i] * across.y + edge[i + 1] * length.y + edge[i + 2] * front.y,
        );
      ankle.set(foot[0] + k * 0.02, -lowest, foot[2] + 0.149);
      ankle.x += (pose.pelvis[0] + k * butterflyPad.toe - ankle.x) * roll;
      const gap = k * (ankle.x + length.x * 0.664 - pose.pelvis[0]);
      // The inside corner of the thigh rise sweeps through the centre
      // before the pad is flat. Separate the two faces throughout that
      // arc, allowing just the small seam once the inner edges land.
      const inside = 0.14 * Math.abs(across.x) + (0.08 - 0.017 * roll) * Math.abs(front.x);
      ankle.x += k * Math.max(0, 0.002 + inside - gap);
      ankle.z += (butterflyPad.depth - ankle.z) * roll;
    }
  }
  return { align, meshes: pieces.map((v) => v.mesh) };
}
