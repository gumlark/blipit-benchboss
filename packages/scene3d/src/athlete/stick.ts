import { Mesh, MeshPhongMaterial } from "three";
import type { Player } from "@blipit/league";
import { black, loft, tint, white, type Ring } from "./shape";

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
  const shape = loft(layers, 8, 0.41);
  tint(shape, (i) => {
    const y = layers[Math.floor(i / 8)][0];
    return y < 0.07
      ? p.tape
      : y >= 0.49 && goalie
        ? white
        : (y >= 0.208 && y < 0.228) || (y >= 0.36 && y < 0.37)
          ? "#aaebf1"
          : paint;
  });
  const group = new Mesh(shape, new MeshPhongMaterial({ vertexColors: true, shininess: 67 }));
  const curve = loft(
    [
      [-0.015, 0.013, 0.023, 0],
      [0.013, 0.014, 0.032, 0.002],
      [0.077, 0.011, 0.032, 0.003],
      [0.159, 0.011, 0.034, 0.003, 0.003],
      [0.245, 0.012, 0.036, 0.002, 0.014],
      [0.287, 0.011, 0.034, -0.002, 0.03],
      [0.3, 0.009, 0.021, -0.008, 0.034],
    ],
    8,
    0.43,
  ).rotateX(Math.PI / 2);
  const blade = new Mesh(curve, new MeshPhongMaterial({ color: p.tape, shininess: 11 }));
  return { group, blade };
}
