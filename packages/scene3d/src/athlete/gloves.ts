import { Matrix4, Vector3, type BufferGeometry } from "three";
import { REST_HANDS, type BoneName, type Vec3 } from "@blipit/sports-core/stage";
import { black, white, joint, loft, piping, vec, type Suit, type Ring } from "./shape";

export function gloves(s: Suit) {
  const { team, p, near, w, goalie } = s;
  for (const k of [-1, 1]) {
    const side = k > 0 ? "l" : "r";
    const bone = ("hand_" + side) as "hand_l" | "hand_r";
    const { direction, palm } = REST_HANDS[side];
    const y = vec(direction).normalize();
    const x = new Vector3().crossVectors(vec(palm), y).normalize();
    const z = new Vector3().crossVectors(x, y);
    const transform = new Matrix4().makeBasis(x, y, z).setPosition(joint(bone));
    const paint = (g: BufferGeometry, tint: string) =>
      w.add(g.applyMatrix4(transform), bone as BoneName, tint);
    const shape = (rows: Ring[], tint: string, exp = 0.65) =>
      paint(loft(rows, near ? 12 : 8, exp), tint);
    const outer = p.gloves ?? (goalie ? white : "#22384f");
    const trim = p.gloves ? team.secondary : team.primary;
    const catchHand = (p.hand === "L" ? 1 : -1) === k;
    // Cuff wraps the jersey. Knuckles close around a shaft through the palm.
    shape(
      [
        [-0.087, 0.083, 0.074, 0, 0, 0.55],
        [-0.07, 0.092, 0.082],
        [-0.029, 0.081, 0.075],
        [-0.007, 0.074, 0.067],
      ],
      outer,
    );
    shape(
      [
        [-0.077, 0.092, 0.083],
        [-0.063, 0.094, 0.084],
      ],
      trim,
    );
    shape(
      [
        [-0.025, 0.073, 0.062],
        [0.014, 0.07, 0.058],
        [0.066, 0.07, 0.058],
        [0.123, 0.064, 0.065, -0.013],
        [0.144, 0.047, 0.046, -0.02],
      ],
      black,
    );
    if (goalie && catchHand) {
      // Curved pocket and laced web on the catching hand.
      shape(
        [
          [0.012, 0.073, 0.063],
          [0.072, 0.129, 0.075],
          [0.159, 0.15, 0.058],
          [0.221, 0.138, 0.037],
          [0.253, 0.084, 0.029],
        ],
        outer,
        0.89,
      );
      shape(
        [
          [0.03, 0.062, 0.025, -0.066],
          [0.119, 0.09, 0.027, -0.067],
          [0.196, 0.092, 0.02, -0.047],
          [0.22, 0.043, 0.01, -0.034],
        ],
        "#5d4733",
      );
      for (let j = -3; j <= 3; j++) {
        const web: Vec3[] = [
          [j * 0.017, 0.084, -0.084],
          [j * 0.032, 0.17, -0.08],
          [j * 0.03, 0.218, -0.046],
        ];
        paint(piping(web, 0.0045), white);
      }
      // Cross-lacing spans the pocket in front of the leather palm.
      for (let j = 0; j < 4; j++) {
        const level = 0.113 + j * 0.026;
        const depth = [-0.087, -0.085, -0.081, -0.065][j];
        const halfWidth = 0.058 + j * 0.01;
        paint(
          piping(
            [
              [-halfWidth, level, depth],
              [0, level - 0.008, depth - 0.006],
              [halfWidth, level, depth],
            ],
            0.0028,
            4,
          ),
          "#c9bb9e",
        );
      }
      paint(
        piping(
          [
            [-0.11, 0.069, -0.024],
            [-0.134, 0.142, -0.037],
            [-0.089, 0.216, -0.029],
            [0, 0.251, -0.018],
            [0.087, 0.226, -0.028],
            [0.129, 0.149, -0.041],
          ],
          0.011,
        ),
        trim,
      );
      continue;
    }
    // Individual raised rolls over each finger and a separate articulated thumb guard.
    for (let j = 0; j < 4; j++) {
      const x = (j - 1.5) * 0.032;
      const h = 0.142 - 0.011 * Math.abs(j - 1.3);
      shape(
        [
          [0.043, 0.015, 0.024, 0.042, x],
          [0.071, 0.016, 0.026, 0.049, x],
          [h - 0.024, 0.015, 0.025, 0.046, x],
          [h + 0.006, 0.014, 0.022, 0.018, x],
          [h + 0.015, 0.013, 0.021, -0.027, x],
          [h, 0.011, 0.017, -0.056, x],
        ],
        outer,
        0.57,
      );
      if (near)
        shape(
          [
            [0.086, 0.015, 0.004, 0.072, x],
            [0.092, 0.014, 0.005, 0.072, x],
          ],
          trim,
        );
    }
    for (let j = 0; j < 2; j++) {
      const a = -0.022 + j * 0.035;
      shape(
        [
          [a, 0.061, 0.021, 0.055],
          [a + 0.009, 0.064, 0.024, 0.058],
          [a + 0.031, 0.061, 0.02, 0.057],
        ],
        j ? outer : trim,
        0.48,
      );
    }
    shape(
      [
        [0.011, 0.019, 0.026, 0, -k * 0.049],
        [0.058, 0.026, 0.028, -0.029, -k * 0.064],
        [0.089, 0.025, 0.03, -0.066, -k * 0.043],
        [0.107, 0.017, 0.022, -0.079, -k * 0.018],
      ],
      trim,
    );
    if (goalie) {
      shape(
        [
          [-0.106, 0.091, 0.035, 0.078],
          [-0.072, 0.105, 0.038, 0.093],
          [0.145, 0.105, 0.038, 0.101],
          [0.194, 0.092, 0.033, 0.127],
        ],
        p.pads ?? outer,
        0.34,
      );
      for (const edge of [-1, 1])
        paint(
          piping(
            [
              [edge * 0.089, -0.095, 0.109],
              [edge * 0.098, -0.07, 0.123],
              [edge * 0.1, 0.145, 0.13],
              [edge * 0.087, 0.19, 0.148],
            ],
            0.004,
            4,
          ),
          team.primary,
        );
      shape(
        [
          [-0.084, 0.022, 0.012, 0.123, 0.072 * k],
          [0.096, 0.018, 0.014, 0.133, 0.013 * k],
          [0.157, 0.014, 0.013, 0.145, -0.041 * k],
        ],
        trim,
        0.5,
      );
    }
  }
}
