import {
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  SpotLight,
  type Group,
  type Scene,
} from "three";
import { lightStage } from "@blipit/sports-core/stage";

export type Lighting = "Matinee" | "Evening" | "Night";

/** Three existing light banks in the rafters, aimed at the two ends and
 * center. Falloff uses rink feet. These lamps need no shadow maps. */
function overheads(scene: Scene) {
  return [-69, 0, 69].map((x) => {
    const spot = new SpotLight(x === 0 ? 0xffeedc : 0xd8edff, 5900, 115, 0.56, 0.72, 2);
    spot.position.set(x, 61, -32);
    spot.target.position.set(x * 0.92, 0, 0);
    spot.visible = false;
    scene.add(spot, spot.target);
    return spot;
  });
}

/** Construct once after the rink. Keep the composed ice texture, board
 * artwork, scoreboard and team marks independent of the house lights. */
export function arenaLighting(scene: Scene, audience: Group) {
  const { key, rim, fill } = lightStage(scene);
  const normal = { key: key.clone(), rim: rim.clone(), fill: fill.clone() };
  const backdrop = scene.background instanceof Color ? scene.background : undefined;
  const fog = scene.fog?.color;
  const sky = backdrop?.clone(),
    haze = fog?.clone();
  const spots = overheads(scene);
  const colors = new Map<Color, Color>();
  const remember = (color: Color) => {
    if (!colors.has(color)) colors.set(color, color.clone());
  };
  // The unlit concrete tiers and upper wall surround both sides of the ice.
  // Exclude mapped signs, transparent glass and meshes inside the boards.
  for (const node of scene.children) {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshBasicMaterial)) continue;
    if (node.material.map || node.material.transparent) continue;
    const geometry = node.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    if (bounds && bounds.max.z > 52 && bounds.min.z < -52) remember(node.material.color);
  }
  let last: Lighting | undefined;
  let sections = -1;

  return (mode: Lighting = "Evening") => {
    // The detailed fan meshes arrive asynchronously. Tint the replacements
    // even if the lighting was selected before the download finished.
    const loaded = audience.children.length;
    if (mode === last && sections === loaded) return false;
    if (sections !== loaded) {
      audience.traverse((node) => {
        if (
          node instanceof Mesh &&
          (node.material instanceof MeshBasicMaterial ||
            node.material instanceof MeshLambertMaterial)
        )
          remember(node.material.color);
      });
      sections = loaded;
    }
    last = mode;
    const bright = mode === "Matinee",
      night = mode === "Night";
    for (const spot of spots) spot.visible = night;
    const house = bright ? 1.58 : night ? 0.33 : 1;
    for (const [color, base] of colors) color.copy(base).multiplyScalar(house);
    if (bright || night) {
      backdrop?.set(bright ? 0x425f79 : 0x030913);
      fog?.set(bright ? 0x6386a1 : 0x08101f);
      fill.color.set(bright ? 0xe6f6ff : 0xa2c4f1);
      fill.groundColor.set(bright ? 0xd7e9f8 : 0x81a5ca);
      fill.intensity = bright ? 1.98 : 0.85;
      key.color.set(bright ? 0xfffcf5 : 0xffe1c1);
      key.intensity = bright ? 1.48 : 1.92;
      key.position.set(-45, bright ? 98 : 69, bright ? 22 : 52);
      rim.color.set(bright ? 0xd9f2ff : 0x8cc7ff);
      rim.intensity = bright ? 0.9 : 1.78;
      rim.position.set(35, bright ? 62 : 37, -68);
    } else {
      if (sky) backdrop?.copy(sky);
      if (haze) fog?.copy(haze);
      for (const [live, base] of [
        [key, normal.key],
        [rim, normal.rim],
        [fill, normal.fill],
      ]) {
        live.position.copy(base.position);
        live.color.copy(base.color);
        live.intensity = base.intensity;
      }
      fill.groundColor.copy(normal.fill.groundColor);
    }
    return true;
  };
}
