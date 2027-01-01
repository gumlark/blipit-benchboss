import { Matrix4, Mesh, MeshPhongMaterial, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bladeExponent, middleBlade } from "../bladeContact";
import type { Player } from "@blipit/league";
import { black, loft, navy, tint, white, type Ring } from "./shape";

// The grip ends at the paddle shoulder. Each curved finger has an open
// bore matched to the eight-sided taped handle, including its bevels.
function keeperGrip(p: Player, shaft: Mesh, portrait: boolean) {
  const side = p.hand === "L" ? -1 : 1;
  const pieces = [];
  if (portrait) {
    // The index braces the broad face at the paddle shoulder.
    const index = loft(
      [
        [-0.041, 0.014, 0.012, -0.03, -side * 0.037],
        [-0.017, 0.019, 0.016, -0.032, -side * 0.028],
        [0.009, 0.017, 0.014, -0.029, -side * 0.014],
        [0.054, 0.014, 0.012, -0.027, side * 0.007],
        [0.068, 0.011, 0.011, -0.026, side * 0.01],
        [0.073, 0.006, 0.007, -0.026, side * 0.01],
      ],
      10,
      0.72,
    );
    tint(index, (i) => (i >= 20 && i < 40 ? (p.gloves ?? white) : navy));
    pieces.push(index);
  }
  for (let j = portrait ? 1 : 0; j < 4; j++) {
    const y = -0.012 - j * 0.024;
    const finger = loft(
      [
        [y + 0.011, 0.0122, 0.0142, 0, 0, 0.42],
        [y - 0.011, 0.0122, 0.0142, 0, 0, 0.42],
        [y - 0.011, 0.024, 0.028, 0, 0, 0.64],
        [y - 0.008, 0.031, 0.035],
        [y + 0.006, 0.032, 0.037],
        [y + 0.011, 0.027, 0.029, 0, 0, 0.8],
        [y + 0.011, 0.0122, 0.0142, 0, 0, 0.42],
      ],
      8,
      0.41,
    );
    finger.setIndex(Array.from(finger.index!.array.slice(0, 6 * 8 * 6)));
    tint(finger, (i, point) => (i >= 24 && i < 40 && point.z < 0 ? (p.gloves ?? white) : navy));
    pieces.push(finger);
  }
  // The thumb locks over the index side. A flexible leather gusset
  // connects the curled fingers to the backhand behind the rigid board.
  const thumb = loft(
    portrait
      ? [
          [-0.069, 0.014, 0.012, 0.016, -side * 0.025],
          [-0.04, 0.017, 0.018, 0.026, -side * 0.028],
          [-0.008, 0.017, 0.016, 0.028, -side * 0.019],
          [0.019, 0.014, 0.012, 0.026, -side * 0.009],
          [0.027, 0.009, 0.008, 0.026, -side * 0.006],
        ]
      : [
          [-0.091, 0.009, 0.014, -0.018, -side * 0.028],
          [-0.069, 0.016, 0.022, -0.024, -side * 0.038],
          [-0.038, 0.017, 0.015, -0.034, -side * 0.028],
          [-0.019, 0.014, 0.012, -0.041, -side * 0.008],
        ],
    8,
    0.65,
  );
  tint(thumb, () => p.pads ?? p.gloves ?? white);
  pieces.push(thumb);
  const gusset = loft(
    [
      [-0.086, 0.011, 0.012, -0.023, -side * 0.025],
      [-0.069, 0.026, 0.031, -0.049, -side * 0.047],
      [-0.024, 0.031, 0.041, -0.055, -side * 0.05],
      [-0.012, 0.024, 0.029, -0.043, -side * 0.04],
    ],
    8,
    0.64,
  );
  tint(gusset, () => navy);
  pieces.push(gusset);
  const fingers = new Mesh(
    mergeGeometries(pieces),
    new MeshPhongMaterial({ vertexColors: true, shininess: 10 }),
  );
  for (const part of pieces) part.dispose();
  fingers.name = "Blocker grip";
  shaft.add(fingers);
  const x = new Vector3(),
    z = new Vector3(),
    frame = new Matrix4();
  // The paddle's broad side faces play. Compressing the articulated
  // paddle should never compress the gripping fingers along with it.
  return (direction: Vector3) => {
    x.set(1, 0, 0).projectOnPlane(direction).normalize();
    z.crossVectors(x, direction);
    shaft.quaternion.setFromRotationMatrix(frame.makeBasis(x, direction, z));
    fingers.scale.y = 1 / shaft.scale.y;
  };
}

// Shape the heel in the plane of the blade, following the live shaft
// toward the ice. The paddle comes in at a different pitch and lie.
function fitHeel(
  geometry: ReturnType<typeof loft>,
  goalie: boolean,
  yaw: number,
  direction: Vector3,
) {
  const axis = direction.clone().applyAxisAngle(new Vector3(0, 1, 0), -yaw);
  const positions = geometry.attributes.position;
  // Distance back up the shaft, station on the blade, width, depth, bend.
  const sections = [
    [0.105, 0, goalie ? 0.017 : 0.011, goalie ? 0.042 : 0.017, 0],
    [0.073, 0, goalie ? 0.016 : 0.011, goalie ? 0.042 : 0.019, 0.06],
    [0.045, 0, goalie ? 0.015 : 0.011, goalie ? 0.041 : 0.023, 0.18],
    [0.022, 0, 0.012, goalie ? 0.04 : 0.026, 0.4],
    [0.007, 0.005, 0.011, goalie ? 0.042 : 0.029, 0.72],
    [0, 0.019, 0.01, goalie ? 0.043 : 0.032, 0.93],
  ];
  const rounded = (x: number) => Math.sign(x) * Math.abs(x) ** 0.43;
  sections.forEach(([back, station, width, depth, turn], row) => {
    const tangent = axis
      .clone()
      .lerp(new Vector3(0, 0, 1), turn)
      .normalize();
    const lateral = new Vector3(1, 0, 0).projectOnPlane(tangent).normalize();
    const vertical = tangent.clone().cross(lateral);
    const center = axis.clone().multiplyScalar(-back);
    center.z += station;
    center.y -= turn * 0.003;
    for (let i = 0; i < 16; i++) {
      const theta = (i * Math.PI) / 8;
      const v = center
        .clone()
        .addScaledVector(lateral, width * rounded(Math.sin(theta)))
        .addScaledVector(vertical, -depth * rounded(Math.cos(theta)));
      positions.setXYZ(row * 16 + i, v.x, v.y, v.z);
    }
  });
  positions.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
}

// Stations along the blade, in metres. The toe curls toward the forehand.
// A keeper lists the catching hand, so the blocker is on the opposite side.
function tapedBlade(p: Player, goalie: boolean) {
  const bend = p.hand === "L" ? -1 : 1;
  const curveAt = (t: number) => bend * (goalie ? 0.015 : 0.048) * t ** 2.45;
  const length = goalie ? 0.375 : 0.303;
  // Six sections are fitted once the arm rig supplies the handle direction.
  const rings: Ring[] = Array.from({ length: 6 }, (_, i) => [i * 0.004, 0.01, 0.025]);
  const edge = goalie ? 0.051 : 0.04;
  // Slightly raised overlap every 19 mm, with a shallow rocker at the heel and toe.
  for (let station = 0.032; station < length - 0.031; station += 0.019) {
    for (const seam of [0, 0.001, 0.003]) {
      const t = (station + seam) / length;
      const radius = (goalie ? 0.046 : 0.035) + 0.002 * t;
      const rise = 0.005 * Math.max(0, 1 - 4 * t) ** 2 + 0.009 * Math.max(0, 4 * t - 3) ** 2;
      rings.push([
        station + seam,
        0.009 - 0.0045 * t + (seam === 0.001 ? 0.0006 : 0),
        radius,
        edge - radius - rise,
        curveAt(t),
        seam === 0.001 ? 0.81 : 1,
      ]);
    }
  }
  for (const [inset, depth] of [
    [0.027, 0.0355],
    [0.019, 0.034],
    [0.012, 0.031],
    [0.006, 0.026],
    [0.002, 0.018],
    [0.0005, 0.01],
    [0, 0.003],
  ]) {
    rings.push([
      length - inset,
      0.005,
      depth * (goalie ? 1.25 : 1),
      goalie ? -0.001 : -0.002,
      curveAt(1 - inset / length),
    ]);
  }
  return loft(rings, 16, 0.52, (point, row) => {
    // Open the face progressively. Local -Z becomes the upper edge.
    if (row >= 6)
      point.x +=
        bend * (goalie ? 0.075 : 0.22) * (point.y / length) * (point.z - (rings[row][3] ?? 0));
  }).rotateX(Math.PI / 2);
}

export function shaft(p: Player, goalie: boolean, portrait = false) {
  const paint = p.stick ?? black;
  const layers: (Ring & { 5?: number })[] = [
    [-0.076, 0.016, 0.018],
    [-0.057, 0.016, 0.018],
    [-0.055, 0.013, 0.016],
    [0.069, 0.013, 0.016],
    [0.072, 0.012, 0.015],
    [0.203, 0.012, 0.015],
    [0.208, 0.012, 0.015],
    [0.226, 0.012, 0.015],
    [0.229, 0.012, 0.015],
    [0.357, 0.012, 0.015],
    [0.36, 0.012, 0.015],
    [0.369, 0.012, 0.015],
    [0.38, 0.012, 0.015],
    [0.447, 0.011, 0.016],
    [0.48, 0.011, 0.016],
    [0.496, goalie ? 0.043 : 0.011, 0.016],
    [0.901, goalie ? 0.043 : 0.011, 0.016],
    [0.96, goalie ? 0.037 : 0.009, 0.015],
    [1.01, goalie ? 0.032 : 0.009, 0.014],
  ];
  // The knob projects behind a goalie's grip. The paddle starts directly
  // below the blocker, flaring out into a wider, flatter stick.
  if (goalie)
    layers.splice(
      0,
      layers.length,
      [-0.56, 0.017, 0.018],
      [-0.528, 0.017, 0.018],
      [-0.526, 0.013, 0.016],
      [-0.45, 0.013, 0.016],
      [-0.446, 0.012, 0.014],
      [0.005, 0.012, 0.014],
      [0.04, 0.019, 0.015],
      [0.09, 0.043, 0.016],
      [0.9, 0.044, 0.016],
      // Taper into the taped heel. A broad end projecting past the hinge
      // cuts through the blade as the blocker rotates over it.
      [0.942, 0.039, 0.015],
      [0.949, 0.037, 0.015],
      [0.969, 0.029, 0.013],
      [0.985, 0.018, 0.011],
      [1, 0.008, 0.008],
    );
  if (portrait && !goalie) {
    // The end stop sits just beyond the little finger, with a wrapped
    // handle, rectangular carbon shaft and taper into the hosel.
    layers.splice(
      0,
      layers.length,
      [-0.029, 0.016, 0.018],
      [-0.018, 0.016, 0.018],
      [-0.016, 0.013, 0.016],
      [0.068, 0.013, 0.016],
      [0.07, 0.012, 0.015],
      [0.29, 0.012, 0.015],
      [0.3, 0.012, 0.015],
      [0.31, 0.012, 0.015],
      [0.49, 0.012, 0.015],
      [0.5, 0.012, 0.015],
      [0.51, 0.012, 0.015],
      [0.83, 0.011, 0.014],
      [0.915, 0.009, 0.015],
      [0.927, 0.009, 0.014],
      [0.94, 0.006, 0.007],
    );
  }
  if (portrait && goalie) {
    layers.splice(9, layers.length - 9, [0.92, 0.038, 0.013], [0.935, 0.032, 0.012]);
    // Contrasting chevrons on the paddle follow its flat face.
    layers.splice(
      8,
      0,
      ...[0.22, 0.23, 0.27, 0.28, 0.305, 0.315, 0.68, 0.69, 0.7, 0.71].map((y): Ring => [
        y,
        0.043,
        0.016,
      ]),
    );
  }
  const shape = loft(layers, 8, 0.41, (point, i) => {
    const y = layers[i][0];
    if (portrait && goalie && y >= 0.22 && y <= 0.71) point.y += Math.abs(point.x) * 0.75;
  });
  tint(shape, (i) => {
    const y = layers[Math.floor(i / 8)][0];
    if (goalie) {
      if (y < -0.448 || y >= 0.949) return p.tape;
      if (portrait && ((y >= 0.23 && y <= 0.27) || y === 0.305 || y === 0.69 || y === 0.7))
        return paint;
      return y >= 0.04 ? white : paint;
    }
    if (portrait) return y < 0.07 ? p.tape : y === 0.3 || y === 0.5 ? "#a2b6c6" : paint;
    return y < 0.07
      ? p.tape
      : (y >= 0.208 && y < 0.228) || (y >= 0.36 && y < 0.37)
        ? "#aaebf1"
        : paint;
  });
  const group = new Mesh(shape, new MeshPhongMaterial({ vertexColors: true, shininess: 67 }));
  // Mirror the curve itself as well as the yaw. Keep the keeper profile intact.
  const bend = !goalie && p.hand === "R" ? -1 : 1;
  const [station, width, depth, drop, offset] = middleBlade[1];
  const curve = portrait
    ? tapedBlade(p, goalie)
    : loft(
        [
          goalie ? [-0.021, 0.015, 0.027, 0] : [-0.015, 0.013, 0.023, 0],
          goalie ? [0.013, 0.017, 0.034, 0.002] : [0.013, 0.014, 0.032, 0.002],
          middleBlade[0],
          [station, width, depth, drop, bend * offset],
          [0.245, 0.012, 0.036, 0.002, bend * 0.014],
          [0.287, 0.011, 0.034, -0.002, bend * 0.03],
          [0.3, 0.009, 0.021, -0.008, bend * 0.034],
        ],
        8,
        bladeExponent,
      ).rotateX(Math.PI / 2);
  if (goalie && !portrait) curve.scale(1, 1.36, 1.22);
  const blade = new Mesh(
    curve,
    new MeshPhongMaterial({ color: p.tape, vertexColors: portrait, shininess: 11 }),
  );
  if (portrait) curve.computeBoundingBox();
  const restHeight = portrait ? 0.001 - curve.boundingBox!.min.y : 0;
  const portraitYaw = (p.hand === "L" ? 1 : -1) * (goalie ? 1.406 : 1.11);
  const fingers = goalie ? keeperGrip(p, group, portrait) : undefined;
  const poseGrip = portrait
    ? (direction: Vector3) => {
        fingers?.(direction);
        fitHeel(curve, goalie, portraitYaw, direction);
      }
    : fingers;
  return { group, blade, restHeight, portraitYaw, poseGrip };
}
