import { foldBinding } from "./gloveFold";
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from "three";
import { REST_HANDS, type Vec3 } from "@blipit/sports-core/stage";
import { navy, white, joint, joints, loft, piping, vec, type Suit, type Ring } from "./shape";

type Paint = (part: BufferGeometry, color: string) => void;

// One local coordinate system for both hands. +Y follows the fingers and
// -Z points out of the palm. Work in metres, before the rig's height scale.
export function gloves(s: Suit) {
  if (!s.goalie) return;
  let bind: ReturnType<typeof foldBinding> | undefined;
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

    const forearm = side === "l" ? "lowerarm_l" : "lowerarm_r";
    const axis = joint(bone).sub(joint(forearm)).normalize();
    const rotation = new Quaternion().setFromUnitVectors(y, axis);
    const wrist = joint(bone);
    // The opening must always face the elbow. Bind its inner lip and lining
    // to the forearm, fading into the palm over the short flexible gusset.
    // Rotate the bind frame too, since the relaxed hand is not collinear
    // with the forearm in the source skeleton.
    const sleeve: Paint = (g, color) => {
      const pos = g.attributes.position;
      const pivot = new Vector3();
      const turn = new Quaternion();
      joints(g, forearm, bone, (p) => p.y / 0.081);
      for (let i = 0; i < pos.count; i++) {
        pivot.fromBufferAttribute(pos, i).applyMatrix4(transform).sub(wrist);
        const handWeight = g.attributes.skinWeight.getY(i);
        pivot.applyQuaternion(turn.identity().slerp(rotation, 1 - handWeight)).add(wrist);
        pos.setXYZ(i, pivot.x, pivot.y, pivot.z);
      }
      g.computeVertexNormals();
      s.w.add(g, forearm, color);
    };
    if ((s.p.hand === "L") === (k === 1)) {
      const first = s.w.indexCount;
      catcher(s, k, paint, sleeve);
      bind = foldBinding(first, s.w.indexCount, transform);
    } else blocker(s, k, paint, sleeve);
  }
  return bind;
}

// The two padded wings meet only at the heel. Above the break there is
// air between the laces. In particular, no solid hand fills the web.
export function catcher(
  { p, team, near }: Pick<Suit, "p" | "team" | "near">,
  k: number,
  paint: Paint,
  sleeve: Paint = paint,
) {
  const shell = p.gloves ?? white;
  const trim = p.gloves ? team.secondary : team.primary;
  const edge = "#ecece4",
    binding = "#cbc9bc";
  const section = (rows: Ring[], color: string, e = 0.57) => {
    const bind = rows[0][0] < 0.081 ? sleeve : paint;
    bind(
      loft(
        rows.map(([y, w, d, z, x, t]) => [y, w, d, z, (x ?? 0) * k, t]),
        near ? 16 : 12,
        e,
      ),
      color,
    );
  };
  const cord = (points: Vec3[], radius: number, color = edge, n = 4) =>
    (points.some((point) => point[1] < 0.081) ? sleeve : paint)(
      piping(
        points.map(([x, y, z]) => [x * k, y, z]),
        radius,
        n,
      ),
      color,
    );
  // An open gauntlet wraps the forearm. Walk down the dark lining,
  // roll around the lip and return along the shell. End caps sit well
  // inside the break instead of drawing a solid disk over the sleeve.
  const cuff: Ring[] = [
    [0.018, 0.066, 0.056, 0.002, 0, 0.04],
    [-0.036, 0.088, 0.063, 0.002, 0, 0.075],
    [-0.099, 0.101, 0.071, 0.003, 0, 0.11],
    [-0.115, 0.107, 0.077, 0.005, 0, 0.38],
    [-0.114, 0.117, 0.086, 0.005, 0, 0.9],
    [-0.104, 0.118, 0.086, 0.005, 0, 1],
    [-0.031, 0.107, 0.073, 0.005],
    [0.023, 0.107, 0.068, 0.002],
    [0.081, 0.094, 0.054],
    [0.114, 0.054, 0.033],
  ];
  const flare = (p: Vector3) => {
    const back = Math.max(0, Math.min(1, -p.y / 0.09));
    p.y += back * (p.z * 0.135 - p.x * k * 0.057);
    p.z += back * Math.abs(p.x) * 0.061;
  };
  sleeve(loft(cuff, near ? 20 : 12, 0.49, flare), shell);
  // A bound wrist strap closes around the arm independently of the palm.
  const strap = loft(
    [
      [-0.073, 0.115, 0.081, 0.007, 0, 0.66],
      [-0.068, 0.118, 0.084, 0.007],
      [-0.043, 0.113, 0.08, 0.006],
      [-0.038, 0.108, 0.076, 0.006, 0, 0.65],
    ],
    near ? 20 : 12,
    0.49,
    flare,
  );
  // Keep only the side faces. Capping this band would block the opening.
  strap.setIndex(Array.from(strap.index!.array.slice(0, 6 * 3 * (near ? 20 : 12))));
  sleeve(strap, trim);
  // The one-piece thumb board overlaps the cuff face. Its rolled
  // corner is longer on the thumb side, with a separate heel binding.
  section(
    [
      [-0.127, 0.073, 0.006, -0.069, 0.026, 0.66],
      [-0.119, 0.106, 0.009, -0.071, 0.006],
      [-0.043, 0.11, 0.014, -0.066, 0.004],
      [-0.008, 0.088, 0.014, -0.067, 0.028],
      [0.045, 0.05, 0.011, -0.066, 0.079],
      [0.087, 0.021, 0.008, -0.059, 0.101],
    ],
    shell,
    0.38,
  );
  section(
    [
      [-0.113, 0.104, 0.004, -0.079, 0.006],
      [-0.094, 0.105, 0.005, -0.08, 0.006],
      [-0.068, 0.051, 0.005, -0.081, 0.059],
      [-0.059, 0.009, 0.003, -0.08, 0.098],
    ],
    trim,
    0.34,
  );
  cord(
    [
      [-0.103, -0.047, -0.069],
      [-0.1, -0.115, -0.075],
      [-0.082, -0.124, -0.075],
      [0.092, -0.124, -0.075],
      [0.112, -0.111, -0.073],
      [0.12, -0.02, -0.07],
    ],
    0.0055,
  );
  // Flapped backhand, diagonal wrist strap and a dark gusset. Keep
  // the back readable when the goalie turns the pocket away from TV.
  section(
    [
      [-0.074, 0.089, 0.009, 0.075, -0.005, 0.54],
      [-0.057, 0.096, 0.011, 0.078, -0.004],
      [0.017, 0.103, 0.012, 0.069, -0.012],
      [0.067, 0.091, 0.01, 0.063, -0.024],
      [0.106, 0.06, 0.011, 0.052, -0.047],
      [0.118, 0.02, 0.009, 0.04, -0.072],
    ],
    shell,
    0.43,
  );
  cord(
    [
      [-0.128, 0.073, 0.045],
      [-0.084, 0.097, 0.064],
      [-0.01, 0.079, 0.066],
      [0.055, 0.05, 0.074],
      [0.074, 0.013, 0.065],
    ],
    0.005,
    binding,
  );
  section(
    [
      [-0.058, 0.093, 0.005, 0.089],
      [-0.041, 0.097, 0.006, 0.087],
      [-0.019, 0.046, 0.005, 0.085, 0.051],
    ],
    trim,
    0.36,
  );
  // A cupped finger roll, arcing around the little-finger side.
  section(
    [
      [0.011, 0.042, 0.049, 0, -0.064],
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
      [-0.035, 0.034, 0.045, 0.003, 0.076],
      [0.044, 0.054, 0.06, 0.002, 0.081],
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
  // Back of the finger board is articulated above the knuckles.
  // The eyelets terminate on the rounded binding, outside the catch.
  for (let n = 0; n < 3; n++) {
    const t = n / 2;
    cord(
      [
        [-0.16 + 0.052 * t, 0.082, 0.01 + 0.039 * t],
        [-0.176 + 0.064 * t, 0.13, 0.002 + 0.036 * t],
        [-0.16 + 0.056 * t, 0.19, -0.021 + 0.029 * t],
        [-0.121 + 0.028 * t, 0.231, -0.052],
      ],
      0.0045,
      n === 0 ? trim : edge,
    );
    const y = 0.085 + n * 0.043;
    cord(
      [
        [0.126, y, -0.077],
        [0.151, y + 0.006, -0.067],
        [0.166, y + 0.011, -0.041],
        [0.155, y + 0.012, -0.018],
      ],
      0.0038,
      binding,
    );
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

function blocker(
  { p, team, near }: Pick<Suit, "p" | "team" | "near">,
  k: number,
  paint: Paint,
  sleeve: Paint,
) {
  const shell = p.pads ?? p.gloves ?? white,
    trim = team.primary;
  const pad = (rows: Ring[], color: string, e = 0.48) =>
    paint(loft(rows, near ? 16 : 12, e), color);
  // Turn the lining back over the cuff lip and hem at the wrist. Both
  // the gauntlet and its trim stay hollow, even when the hand hinges.
  const guard = (rows: Ring[], color: string) => {
    const steps = near ? 16 : 12;
    const g = loft(rows, steps, 0.82);
    g.setIndex(Array.from(g.index!.array.slice(0, 6 * steps * (rows.length - 1))));
    sleeve(g, color);
  };
  guard(
    [
      [0.004, 0.052, 0.053, 0, 0, 0.06],
      [-0.038, 0.055, 0.054, 0, 0, 0.1],
      [-0.102, 0.06, 0.059, 0, 0, 0.12],
      [-0.114, 0.066, 0.065, 0, 0, 0.53],
      [-0.111, 0.072, 0.072],
      [-0.098, 0.072, 0.073],
      [-0.032, 0.065, 0.063],
      [0.003, 0.064, 0.063],
      [0.004, 0.052, 0.053, 0, 0, 0.45],
    ],
    p.gloves ?? white,
  );
  guard(
    [
      [-0.083, 0.071, 0.071, 0, 0, 0.62],
      [-0.079, 0.073, 0.073],
      [-0.059, 0.071, 0.07],
      [-0.055, 0.068, 0.067, 0, 0, 0.62],
    ],
    trim,
  );
  // Hold the side shield on the palm. The four finger stalls and thumb
  // pivot around the handle below it as the stick angle changes.
  pad(
    [
      [0.006, 0.042, 0.008, 0.062, 0],
      [0.038, 0.058, 0.007, 0.061, -k * 0.009],
      [0.076, 0.06, 0.007, 0.061, -k * 0.011],
      [0.112, 0.055, 0.007, 0.061, -k * 0.008],
      [0.136, 0.043, 0.007, 0.061, -k * 0.002],
    ],
    navy,
    0.72,
  );
  pad(
    [
      [0.014, 0.016, 0.009, 0.067, k * 0.058],
      [0.06, 0.024, 0.009, 0.067, k * 0.071],
      [0.145, 0.022, 0.009, 0.067, k * 0.073],
      [0.162, 0.014, 0.013, 0.064, k * 0.073],
    ],
    shell,
  );
  paint(
    piping(
      [
        [k * 0.054, 0.018, 0.06],
        [k * 0.067, 0.067, 0.059],
        [k * 0.066, 0.132, 0.059],
        [k * 0.071, 0.16, 0.052],
      ],
      0.004,
      4,
    ),
    trim,
  );
  // A padded heel bridges to the articulating finger gusset, leaving
  // the paddle relief open along the bottom edge of the board.
  pad(
    [
      [0.026, 0.018, 0.012, 0.031, -k * 0.047],
      [0.053, 0.023, 0.023, 0.024, -k * 0.058],
      [0.08, 0.023, 0.026, 0.025, -k * 0.06],
      [0.106, 0.023, 0.021, 0.029, -k * 0.066],
      [0.119, 0.018, 0.013, 0.045, -k * 0.063],
    ],
    navy,
    0.68,
  );
  // Kick at the wrist deflects pucks away. The toe rolls back toward the glove.
  const profile: Ring[] = [
    [-0.159, 0.092, 0.023, 0.144, 0, 0.76],
    [-0.142, 0.102, 0.032, 0.131],
    [-0.079, 0.103, 0.037, 0.106],
    [0.074, 0.103, 0.037, 0.094],
    [0.16, 0.103, 0.036, 0.094],
    [0.192, 0.099, 0.024, 0.094],
    [0.203, 0.088, 0.015, 0.092, 0, 0.8],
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
