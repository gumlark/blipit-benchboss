import {
  Bone,
  Color,
  Float32BufferAttribute,
  Matrix4,
  Skeleton,
  Vector3,
  BufferGeometry,
  type Object3D,
  type SkinnedMesh,
} from "three";
import { BONES, type Vec3 } from "@blipit/sports-core/stage";
import { loft, smooth, tint, type Ring, type Suit } from "./shape";

// Four-roll construction. Dimensions below are millimetres in the grip frame.
// X runs along the handle, Y towards the fingertips, Z out of the backhand.
// The stick has its own physical channel, centred at Y=Z=0.
function sew(s: Suit, side: number, anchor: number) {
  const { p, team, near, w } = s;
  const shell = p.gloves ?? "#20334c";
  const trim = p.gloves ? team.secondary : team.primary;
  const piping = new Color(shell).getHSL({ h: 0, s: 0, l: 0 }).l > 0.68 ? "#202634" : "#ebf0f5";
  const binding = "#101724";
  const suede = "#d4b891";
  const gusset = "#292f3a";
  const add = (g: BufferGeometry, color: string) => {
    // Mirror the pattern, including winding, so the thumb always opposes
    // the index finger. Only the heel of the palm flexes with the cuff.
    const a = g.attributes.position;
    const skin: number[] = [],
      weights: number[] = [];
    for (let i = 0; i < a.count; i++) {
      const bend = smooth((-a.getY(i) - 32) / 73);
      skin.push(anchor, anchor + 1, 0, 0);
      weights.push(1 - bend, bend, 0, 0);
    }
    g.setAttribute("skinIndex", new Float32BufferAttribute(skin, 4));
    g.setAttribute("skinWeight", new Float32BufferAttribute(weights, 4));
    g.scale(side * 0.001, 0.001, 0.001);
    if (side < 0) {
      const ix = g.index!.array;
      for (let i = 0; i < ix.length; i += 3) {
        const a = ix[i];
        ix[i] = ix[i + 1];
        ix[i + 1] = a;
      }
    }
    w.add(g, side > 0 ? "hand_l" : "hand_r", color);
  };

  // A dark fabric sleeve sits behind four separate, flared wrist petals.
  // The palm side is shorter to leave the wrist free to hinge.
  add(
    loft(
      [
        [-159, 81, 74, 0, 0, 0.65],
        [-110, 72, 65],
        [-78, 60, 51, 5],
        [-47, 52, 32, 12],
        [-23, 54, 23, 23],
        [11, 56, 14, 31],
      ],
      near ? 10 : 8,
      0.77,
    ),
    binding,
  );
  for (const [angle, span, offset] of [
    [0, 1.01, 0],
    [1.5, 0.45, 8],
    [-1.5, 0.45, 7],
    [Math.PI, 1.1, 18],
  ]) {
    const panel = loft(
      [
        [-167 + offset, 0.91, 7, 83, 0, 0.68],
        [-158 + offset, 1, 14, 82],
        [-146 + offset, 1, 14, 81],
        [-107 + offset, 1, 13, 74],
        [-98 + offset, 0.93, 7, 73, 0, 0.67],
      ],
      8,
      0.63,
      (v) => {
        const theta = angle + v.x * span;
        v.set(v.z * 1.09 * Math.sin(theta), v.y + 7 * Math.sin(theta), v.z * Math.cos(theta));
      },
    );
    tint(panel, (i) => {
      const row = Math.floor(i / 8);
      if (row === 0 || row === 4) return binding;
      if (row === 1) return piping;
      return !angle ? trim : shell;
    });
    add(panel, "#ffffff");
  }

  // The reinforcement tapers into the finger stalls. Keep the palm concave
  // at the shaft instead of filling the centre with a solid mitten.
  add(
    loft(
      [
        [-92, 47, 8, -33],
        [-77, 54, 11, -31],
        [-50, 55, 13, -21],
        [-28, 56, 14, -2],
        [-15, 56, 10, 19],
        [4, 54, 7, 23],
      ],
      6,
      0.55,
    ),
    suede,
  );
  add(
    loft(
      [
        [-91, 33, 4, -40, -6],
        [-76, 39, 5, -41, -12],
        [-52, 31, 5, -32, -21],
        [-34, 16, 4, -21, -35],
      ],
      6,
      0.62,
    ),
    gusset,
  );

  // The rolls arch across the metacarpals. Bevels and dark binding keep
  // the four distinct foam inserts legible in the broadcast camera.
  for (let n = 0; n < 4; n++) {
    const width = 57 + n * 1.6;
    const pad = loft(
      [
        [-width, 9, 9, 0, 0, 0.6],
        [-width + 6, 12, 15],
        [0, 12, 16],
        [width - 6, 12, 15],
        [width, 9, 9, 0, 0, 0.65],
      ],
      8,
      0.48,
      (v) => {
        const x = v.y;
        v.set(x, -88 + n * 25 - v.x + x * 0.054, 53 + v.z - 12 * (x / width) ** 2);
      },
    );
    // The narrow welt follows each pad independently. Sample the actual
    // bevels so there is no flat stripe floating over the flex channels.
    const seam = new BufferGeometry();
    const points: number[] = [],
      faces: number[] = [];
    const rows = pad.attributes.position;
    for (const panel of [1, 3]) {
      for (const cut of [2, 1, 0, 7, 6]) {
        for (const edge of [-1, 1]) {
          const a = new Vector3().fromBufferAttribute(rows, cut + 16);
          const b = new Vector3().fromBufferAttribute(rows, cut + panel * 8);
          const t = (0.636 * width + edge * 2.25 * (panel - 2)) / (width - 6);
          a.lerp(b, t);
          points.push(a.x, a.y, a.z + 1.5);
        }
        if (cut !== 2) {
          const a = points.length / 3 - 4;
          faces.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        }
      }
    }
    seam.setAttribute("position", new Float32BufferAttribute(points, 3));
    seam.setIndex(faces);
    seam.computeVertexNormals();
    add(seam, piping);
    add(pad, shell);
  }
  for (const sign of [-1, 1]) {
    // Separate side walls on the little finger and index edges.
    add(
      loft(
        [
          [-90, 9, 17, 12, 54 * sign],
          [-81, 12, 21, 17, 57 * sign],
          [-49, 13, 23, 20, 58 * sign],
          [-44, 9, 16, 24, 58 * sign],
        ],
        5,
        0.54,
      ),
      shell,
    );
  }

  // Four curled fingers, each with a dark gusset and two independent
  // knuckle pads. Radial rows pass around, and then under, the handle.
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 30;
    const extent = [168, 187, 196, 185][j];
    const size = j ? 1 : 0.91;
    const arc = (rows: Ring[], color: string, sides: number) => {
      const piece = loft(rows, sides, 0.54, (v) => {
        const angle = (v.y * Math.PI) / 180;
        v.set(x + v.x * size, v.z * Math.sin(angle), v.z * Math.cos(angle));
      });
      add(piece, color);
    };
    arc(
      [
        [-17, 14, 9, 30],
        [47, 15, 9, 30],
        [98, 15, 9, 30],
        [145, 14, 9, 30],
        [extent + 5, 11, 7, 31],
      ],
      gusset,
      5,
    );
    arc(
      [
        [-1, 12, 9, 49, 0, 0.7],
        [10, 15, 13, 48],
        [44, 15, 14, 47],
        [76, 15, 13, 45],
        [82, 13, 9, 44, 0, 0.61],
      ],
      trim,
      near ? 6 : 5,
    );
    arc(
      [
        [86, 13, 9, 44, 0, 0.6],
        [96, 15, 12, 45],
        [133, 15, 13, 45],
        [extent - 11, 14, 11, 44],
        [extent, 11, 8, 43, 0, 0.7],
      ],
      shell,
      near ? 6 : 5,
    );
  }

  // Only the guide hand has an open saddle in the portrait. Its thumb
  // lies across the shaft at the index finger, leaving room to slide.
  const guide = near && side === (p.hand === "L" ? 1 : -1);
  add(
    loft(
      guide
        ? [
            [-88, 15, 17, -26, 34],
            [-53, 22, 21, -33, 39],
            [-32, 20, 16, -43, 48],
            [-8, 18, 14, -51, 52],
            [18, 11, 10, -51, 55],
          ]
        : [
            [-88, 15, 17, -22, 38],
            [-53, 22, 21, -26, 51],
            [-32, 21, 17, -40, 44],
            [-11, 20, 14, -55, 31],
            [6, 11, 10, -57, 13],
          ],
      8,
      0.72,
    ),
    suede,
  );
  add(
    loft(
      guide
        ? [
            [-96, 12, 16, -31, 38],
            [-85, 18, 24, -39, 42],
            [-58, 20, 24, -44, 48],
            [-44, 16, 19, -48, 51],
          ]
        : [
            [-96, 12, 16, -19, 57],
            [-85, 18, 24, -21, 63],
            [-58, 20, 26, -24, 65],
            [-47, 16, 19, -29, 65],
          ],
      8,
      0.48,
    ),
    shell,
  );
  add(
    loft(
      guide
        ? [
            [-46, 15, 15, -51, 52],
            [-36, 20, 19, -55, 55],
            [-8, 21, 18, -60, 60],
            [17, 19, 15, -60, 62],
            [26, 11, 10, -53, 60],
          ]
        : [
            [-48, 15, 15, -37, 64],
            [-38, 19, 20, -46, 61],
            [-17, 21, 18, -59, 43],
            [3, 20, 15, -61, 20],
            [11, 11, 10, -60, 12],
          ],
      8,
      0.63,
    ),
    trim,
  );
}

/** Give the padding its own anchors. The arm IK and the bare hands stay
 * independent, and the entire pair still draws in the uniform batch. */
export function skaterGloves(s: Suit) {
  const lower = s.p.hand === "L" ? 1 : -1;
  const parts = [1, -1].map((side, n) => {
    const hand = side > 0 ? "hand_l" : "hand_r";
    const grip = new Bone(),
      cuff = new Bone();
    grip.name = hand + "_glove";
    cuff.name = hand + "_cuff";
    sew(s, side, BONES.length + 2 * n);
    return { side, index: BONES.indexOf(hand), grip, cuff };
  });
  const anchors = parts.flatMap(({ grip, cuff }) => [grip, cuff]);
  const basis = new Matrix4(),
    wrist = new Vector3(),
    elbow = new Vector3();
  const x = new Vector3(),
    y = new Vector3(),
    z = new Vector3(),
    arm = new Vector3();
  const top = new Vector3(),
    end = new Vector3();
  function bind(body: SkinnedMesh) {
    const { bones, boneInverses } = body.skeleton;
    body.add(...anchors);
    body.bind(
      new Skeleton([...bones, ...anchors], [...boneInverses, ...anchors.map(() => new Matrix4())]),
      new Matrix4(),
    );
  }
  function pose(
    body: SkinnedMesh,
    crown: Vec3,
    toe: Vec3,
    contacts: { upper: number; lower: number; portrait?: { upper: Vec3; lower: Vec3 } },
    seated: boolean,
    dropped?: Object3D,
  ) {
    top.fromArray(crown);
    end.fromArray(toe);

    for (const { side, index, grip, cuff } of parts) {
      if (dropped) {
        // Equipment is planted on the ice at the opening exchange. Keep the
        // actual gloves here while the fighters circle with bare hands.
        grip.position
          .set(side * 0.47, 0.097, side === 1 ? -0.31 : -0.84)
          .applyQuaternion(dropped.quaternion)
          .add(dropped.position);
        grip.rotation.set(-Math.PI / 2, 0, side * 0.58);
        grip.quaternion.premultiply(dropped.quaternion);
        cuff.position.copy(grip.position);
        cuff.quaternion.copy(grip.quaternion);
        continue;
      }
      const hand = body.skeleton.bones[index];
      wrist.copy(hand.position);
      elbow.set(0, 0, 0);
      for (let b = hand.parent; b && b !== body; b = b.parent) {
        wrist.applyQuaternion(b.quaternion).add(b.position);
        elbow.applyQuaternion(b.quaternion).add(b.position);
      }
      if (seated) {
        // On the bench there is no shaft. Rest the gloves over the knees.
        grip.position.copy(wrist).addScaledVector(y.set(0.46 * side, 0.29, 0.88), 0.088);
        x.set(-side * 0.19, side, 0.24).normalize();
      } else {
        // Same two contact points as skating(). The thumb at the top faces
        // down the handle and the lower hand opposes it.
        const t = side === lower ? contacts.lower : contacts.upper;
        grip.position.lerpVectors(top, end, t);
        x.subVectors(top, end).normalize().multiplyScalar(lower);
        if (contacts.portrait) {
          // Wrap over the knob and cup the lower shaft from underneath.
          // Mirror the thumb axis so both thumbs lead toward the blade.
          if (side === lower) x.negate();
          y.fromArray(side === lower ? contacts.portrait.lower : contacts.portrait.upper);
        } else if (s.near && side !== lower) {
          // The top glove follows the solved wrist, not the elbow. A
          // forward offset here can show the palm through the forearm.
          y.subVectors(grip.position, wrist);
        } else {
          y.subVectors(grip.position, elbow);
          y.y -= 0.055;
          y.z += 0.058;
        }
      }
      z.crossVectors(x, y).normalize();
      y.crossVectors(z, x);
      grip.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
      // Blend the heel of the palm into the forearm, allowing the cuff to
      // follow a bent wrist without twisting fingers off the shaft.
      arm.subVectors(wrist, elbow).normalize();
      cuff.position.copy(wrist).addScaledVector(arm, 0.103).lerp(grip.position, 0.21);
      arm.lerp(y, 0.27).normalize();
      cuff.quaternion.setFromUnitVectors(y, arm).multiply(grip.quaternion);
    }
  }
  return { bind, pose };
}
