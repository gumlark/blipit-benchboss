import { Matrix4, Vector3, type BufferGeometry } from "three";
import { REST_HANDS, type Vec3 } from "@blipit/sports-core/stage";
import { navy, white, joint, loft, piping, vec, type Suit, type Ring } from "./shape";

type Paint = (part: BufferGeometry, color: string) => void;

// One local coordinate system for both hands. +Y follows the fingers and
// -Z points out of the palm. Work in metres, before the rig's height scale.
export function gloves(s: Suit) {
  if (!s.goalie) return;
  for (const k of [-1, 1]) {
    const side = k > 0 ? "l" : "r";
    const bone = side === "l" ? "hand_l" : "hand_r";
    const { direction, palm } = REST_HANDS[side];
    const y = vec(direction).normalize();
    const x = new Vector3().crossVectors(vec(palm), y).normalize();
    const transform = new Matrix4()
      .makeBasis(x, y, new Vector3().crossVectors(x, y))
      .setPosition(joint(bone));
    const paint: Paint = (g, color) => s.w.add(g.applyMatrix4(transform), bone, color);
    if ((s.p.hand === "L") === (k === 1)) catcher(s, k, paint);
    else blocker(s, k, paint);
  }
}

// The two padded wings meet only at the heel. Above the break there is
// air between the laces. In particular, no solid hand fills the web.
export function catcher(
  { p, team, near }: Pick<Suit, "p" | "team" | "near">,
  k: number,
  paint: Paint,
) {
  const shell = p.gloves ?? white;
  const trim = p.gloves ? team.secondary : team.primary;
  const edge = "#ecece4",
    binding = "#cbc9bc";
  const section = (rows: Ring[], color: string, e = 0.57) => {
    paint(
      loft(
        rows.map(([y, w, d, z, x, t]) => [y, w, d, z, (x ?? 0) * k, t]),
        near ? 16 : 12,
        e,
      ),
      color,
    );
  };
  const cord = (points: Vec3[], radius: number, color = edge, n = 4) =>
    paint(
      piping(
        points.map(([x, y, z]) => [x * k, y, z]),
        radius,
        n,
      ),
      color,
    );
  // Tapered wrist, bevel and the one-piece cuff leading up to the thumb.
  section(
    [
      [-0.112, 0.085, 0.073, 0.008, 0, 0.58],
      [-0.095, 0.105, 0.078, 0.008],
      [-0.038, 0.091, 0.069],
      [0.018, 0.09, 0.065],
      [0.084, 0.094, 0.054],
      [0.114, 0.054, 0.033],
    ],
    shell,
  );
  section(
    [
      [-0.097, 0.106, 0.079, 0.008],
      [-0.085, 0.108, 0.081, 0.006],
      [-0.051, 0.097, 0.073],
      [-0.043, 0.095, 0.072],
    ],
    trim,
  );
  section(
    [
      [-0.105, 0.106, 0.08, 0.009],
      [-0.095, 0.108, 0.082, 0.008],
    ],
    edge,
  );
  // A cupped finger roll, arcing around the little-finger side.
  section(
    [
      [-0.004, 0.047, 0.049, 0, -0.043],
      [0.045, 0.071, 0.065, -0.006, -0.062],
      [0.109, 0.081, 0.063, -0.016, -0.084],
      [0.17, 0.067, 0.052, -0.035, -0.115],
      [0.215, 0.048, 0.043, -0.054, -0.122],
      [0.25, 0.029, 0.029, -0.074, -0.108],
      [0.26, 0.017, 0.018, -0.084, -0.1],
    ],
    shell,
    0.75,
  );
  section(
    [
      [0.009, 0.039, 0.014, -0.047, -0.043],
      [0.06, 0.06, 0.019, -0.065, -0.066],
      [0.116, 0.064, 0.02, -0.072, -0.094],
      [0.176, 0.051, 0.017, -0.082, -0.114],
      [0.222, 0.037, 0.015, -0.097, -0.116],
      [0.248, 0.016, 0.01, -0.098, -0.102],
    ],
    trim,
  );
  // Raised curved thumb and inner break, distinct from the finger wing.
  section(
    [
      [-0.035, 0.053, 0.055, 0.003, 0.036],
      [0.044, 0.063, 0.06, 0.002, 0.061],
      [0.094, 0.062, 0.062, -0.004, 0.087],
      [0.159, 0.054, 0.055, -0.021, 0.114],
      [0.21, 0.045, 0.043, -0.045, 0.119],
      [0.248, 0.026, 0.03, -0.069, 0.102],
      [0.26, 0.016, 0.018, -0.084, 0.094],
    ],
    shell,
    0.72,
  );
  section(
    [
      [-0.045, 0.04, 0.009, -0.067, 0.035],
      [0.026, 0.04, 0.012, -0.064, 0.07],
      [0.108, 0.022, 0.012, -0.065, 0.123],
      [0.188, 0.01, 0.008, -0.078, 0.145],
    ],
    trim,
  );
  cord(
    [
      [-0.015, 0.005, -0.064],
      [-0.008, 0.058, -0.07],
      [0.025, 0.106, -0.062],
      [0.058, 0.155, -0.054],
    ],
    0.006,
    binding,
  );
  // Perimeter binding follows the outer edge. Cross-stitches catch the rolled lip.
  const lip: Vec3[] = [
    [-0.063, 0.001, -0.061],
    [-0.118, 0.044, -0.065],
    [-0.156, 0.106, -0.069],
    [-0.17, 0.168, -0.08],
    [-0.151, 0.217, -0.093],
    [-0.106, 0.253, -0.099],
  ];
  cord(lip, 0.009, edge, 6);
  cord(
    [
      [0.08, 0.0, -0.06],
      [0.127, 0.067, -0.056],
      [0.161, 0.138, -0.051],
      [0.155, 0.205, -0.071],
      [0.105, 0.252, -0.094],
    ],
    0.008,
    edge,
  );
  for (let i = 0; i < lip.length - 1; i++) {
    const a = lip[i],
      b = lip[i + 1];
    for (let j = 0; j < 2; j++) {
      const t = (j + 0.3) / 2,
        x = a[0] * (1 - t) + b[0] * t,
        y = a[1] * (1 - t) + b[1] * t,
        z = a[2] * (1 - t) + b[2] * t;
      cord(
        [
          [x + 0.017, y - 0.004, z - 0.015],
          [x, y, z - 0.011],
          [x - 0.012, y + 0.006, z + 0.015],
        ],
        0.0028,
      );
    }
  }
  // Double T and a deep, laced basket. Outer knots sit on the rails and
  // the centre sinks behind them rather than laying a grid across the face.
  const web = (u: number, v: number): Vec3 => [
    u * (0.035 + 0.066 * v),
    0.103 + 0.18 * v - 0.027 * u * u * v,
    -0.055 - 0.044 * v + (0.081 - 0.037 * v) * Math.sin(Math.PI * v) * (1 - u * u),
  ];
  const span = (n: number, point: (t: number) => Vec3) =>
    Array.from({ length: n + 1 }, (_, i) => point(i / n));
  for (const side of [-1, 1]) {
    cord(
      span(5, (t) => web(side, t)),
      0.008,
      edge,
    );
    cord(
      span(5, (t) => web(side * 0.115, t)),
      0.008,
      binding,
    );
    for (let j = 0; j < 4; j++) {
      const a = (j + 0.36) / 4,
        b = (j + 0.66) / 4;
      cord([web(side * 0.18, a), web(side * 0.56, b), web(side, a)], 0.0035);
      cord([web(side * 0.18, b), web(side * 0.56, a), web(side, b)], 0.0035);
    }
    cord(
      span(8, (t) => web(side * 0.56, t)),
      0.0029,
    );
  }
  cord(
    span(8, (t) => web(2 * t - 1, 1)),
    0.012,
    edge,
    6,
  );
  cord(
    span(8, (t) => web(2 * t - 1, 0.957)),
    0.004,
    trim,
  );
  cord(
    span(5, (t) => web(2 * t - 1, 0)),
    0.008,
    edge,
  );
}

function blocker({ p, team, near }: Pick<Suit, "p" | "team" | "near">, k: number, paint: Paint) {
  const shell = p.pads ?? p.gloves ?? white,
    trim = team.primary;
  const pad = (rows: Ring[], color: string, e = 0.48) =>
    paint(loft(rows, near ? 16 : 12, e), color);
  // Gloved hand and side shield behind the board surround the shaft.
  pad(
    [
      [-0.113, 0.093, 0.064, 0.019, 0, 0.62],
      [-0.088, 0.095, 0.069, 0.018],
      [-0.023, 0.072, 0.061],
      [0.05, 0.07, 0.058],
      [0.128, 0.059, 0.055, -0.006],
      [0.142, 0.033, 0.037],
    ],
    p.gloves ?? white,
  );
  pad(
    [
      [-0.085, 0.096, 0.07, 0.018],
      [-0.068, 0.09, 0.07, 0.018],
    ],
    trim,
  );
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.03;
    pad(
      [
        [0.032, 0.012, 0.024, 0.017, x],
        [0.078, 0.015, 0.041, 0.003, x],
        [0.109, 0.015, 0.027, -0.024, x],
        [0.112, 0.013, 0.016, -0.051, x],
      ],
      navy,
      0.68,
    );
  }
  pad(
    [
      [-0.086, 0.026, 0.047, 0.061, k * 0.071],
      [-0.015, 0.032, 0.069, 0.031, k * 0.079],
      [0.05, 0.028, 0.068, 0.029, k * 0.078],
      [0.132, 0.023, 0.051, 0.058, k * 0.073],
    ],
    shell,
  );
  // Kick at the wrist deflects pucks away. The toe rolls back toward the glove.
  const profile: Ring[] = [
    [-0.159, 0.092, 0.023, 0.144, 0, 0.76],
    [-0.142, 0.102, 0.032, 0.131],
    [-0.079, 0.103, 0.04, 0.103],
    [0.074, 0.103, 0.037, 0.094],
    [0.16, 0.103, 0.036, 0.094],
    [0.192, 0.099, 0.03, 0.088],
    [0.203, 0.088, 0.022, 0.085, 0, 0.8],
  ];
  pad(profile, shell, 0.28);
  for (const edge of [-1, 1]) {
    const rail: Vec3[] = profile.map(([y, w, d, z]) => [
      edge * (w - 0.007),
      y,
      (z ?? 0) + d - 0.003,
    ]);
    paint(piping(rail, 0.0055, 5), shell === navy ? white : navy);
    paint(
      piping(
        rail.map(([x, y, z]) => [x * 0.85, y, z + 0.003]),
        0.007,
      ),
      trim,
    );
  }
  pad(
    [
      [-0.142, 0.087, 0.004, 0.161],
      [-0.098, 0.089, 0.005, 0.149],
      [-0.066, 0.088, 0.004, 0.14],
    ],
    trim,
    0.3,
  );
  pad(
    [
      [0.027, 0.026, 0.004, 0.135, -k * 0.064],
      [0.12, 0.023, 0.004, 0.133, k * 0.025],
      [0.177, 0.018, 0.004, 0.124, k * 0.064],
    ],
    trim,
    0.34,
  );
}
