import { Color, Mesh, MeshPhongMaterial, Vector3, Matrix4, type BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { jointsOf, type BodyPose, type BoneName, type Vec3 } from "@blipit/sports-core/stage";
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
    const boot = (rings: Ring[], c: string, exp = 0.68) =>
      w.add(loft(rings, near ? 16 : 10, exp).translate(x, 0, z), ankle, c);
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
          [-0.047, 0.013, 0.031, fore],
          [-0.026, 0.024, 0.032, fore],
          [-0.004, 0.051, 0.049, fore],
          [0.007, 0.056, 0.051, fore],
        ],
        white,
      );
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
    // A dark rolled binding and embossed ridges trace the padded front.
    join(
      [
        [0.067, 0.011, 0.018, 0.094, -0.114 * k],
        [0.12, 0.011, 0.014, 0.065, -0.123 * k],
        [0.41, 0.012, 0.014, 0.056, -0.125 * k],
        [0.51, 0.012, 0.014, 0.074, -0.123 * k],
        [0.639, 0.011, 0.015, 0.055, -0.12 * k],
      ],
      navy,
      0.66,
    );
    join(
      [
        [0.047, 0.022, 0.011, 0.124, k * 0.075],
        [0.14, 0.028, 0.009, 0.079, k * 0.087],
        [0.404, 0.023, 0.01, 0.074, k * 0.079],
        [0.51, 0.021, 0.014, 0.087, k * 0.081],
        [0.633, 0.026, 0.009, 0.065, k * 0.092],
      ],
      s.team.primary,
    );
    for (const [y, forward] of [
      [0.087, 0.098],
      [0.156, 0.074],
      [0.284, 0.068],
      [0.409, 0.074],
      [0.563, 0.08],
      [0.634, 0.064],
    ]) {
      join(
        [
          [y - 0.01, 0.105, 0.006, forward],
          [y, 0.112, 0.009, forward],
          [y + 0.01, 0.107, 0.006, forward],
        ],
        y > 0.6 ? s.trim : steel,
        0.58,
      );
    }
    join(
      [
        [0.111, 0.019, 0.021, 0.068, k * 0.112],
        [0.159, 0.017, 0.018, 0.06, k * 0.112],
        [0.41, 0.016, 0.018, 0.06, k * 0.119],
        [0.56, 0.016, 0.017, 0.063, k * 0.117],
        [0.635, 0.02, 0.015, 0.05, k * 0.108],
      ],
      s.trim,
      0.52,
    );
    const face = mergeGeometries(shapes);
    for (const g of shapes) g.dispose();
    const mesh = new Mesh(face, material);
    mesh.name = k === 1 ? "Left goalie pad" : "Right goalie pad";
    return { k, mesh };
  });
  const across = new Vector3(),
    length = new Vector3(),
    front = new Vector3(),
    basis = new Matrix4();
  function align(pose: BodyPose, d: number) {
    const j = jointsOf(pose),
      roll = smooth((d - 0.43) / 0.51);
    for (const { k, mesh } of pieces) {
      const knee = k === 1 ? j.calf_l : j.calf_r,
        foot = k === 1 ? j.foot_l : j.foot_r;
      length.fromArray(knee).sub(front.fromArray(foot)).normalize();
      length.x += (-k - length.x) * roll;
      length.y = Math.max(0, length.y * (1 - roll));
      length.z = Math.min(0.48, Math.max(-0.21, length.z)) * (1 - roll) + 0.061 * roll;
      length.normalize();
      across.set(length.y, -length.x, 0).normalize();
      front.crossVectors(across, length);
      mesh.quaternion.setFromRotationMatrix(basis.makeBasis(across, length, front));
      const ankle = mesh.position;
      ankle.set(
        foot[0] + k * 0.02,
        Math.max(0.081, foot[1] - 0.084, 0.137 * Math.abs(across.y) + 0.082 * Math.abs(front.y)),
        foot[2] + 0.149,
      );
      ankle.x += (pose.pelvis[0] + k * 0.66 - ankle.x) * roll;
      const gap = k * (ankle.x + length.x * 0.664 - pose.pelvis[0]);
      ankle.x += k * Math.max(0, 0.002 - gap);
      ankle.y += (0.141 - ankle.y) * roll;
      ankle.z += (0.171 - ankle.z) * roll;
    }
  }
  return { align, meshes: pieces.map((v) => v.mesh) };
}
