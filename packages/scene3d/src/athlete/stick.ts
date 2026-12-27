import { Matrix4, Mesh, MeshPhongMaterial, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bladeExponent, middleBlade } from "../bladeContact";
import type { Player } from "@blipit/league";
import { black, loft, navy, tint, white, type Ring } from "./shape";

// The grip ends at the paddle shoulder. Each curved finger has an open
// bore matched to the eight-sided taped handle, including its bevels.
function keeperGrip(p: Player, shaft: Mesh) {
  const side = p.hand === "L" ? -1 : 1;
  const pieces = [];
  for (let j = 0; j < 4; j++) {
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
    [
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

export function shaft(p: Player, goalie: boolean) {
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
  const shape = loft(layers, 8, 0.41);
  tint(shape, (i) => {
    const y = layers[Math.floor(i / 8)][0];
    if (goalie) {
      if (y < -0.448 || y >= 0.949) return p.tape;
      return y >= 0.04 ? white : paint;
    }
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
  const curve = loft(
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
  if (goalie) curve.scale(1, 1.36, 1.22);
  const blade = new Mesh(curve, new MeshPhongMaterial({ color: p.tape, shininess: 11 }));
  return { group, blade, poseGrip: goalie ? keeperGrip(p, group) : undefined };
}
