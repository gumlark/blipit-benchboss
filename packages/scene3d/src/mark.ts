import { crestLayers } from "@blipit/sports-core/stage";
import type { Team } from "@blipit/league";
import { Color } from "three";
export const contrast = (hex: string) => {
  const { r, g, b } = new Color(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#061628" : "#f7faff";
};

// Only catalog paths enter this cache. Custom colors and save names never become keys.
const shapes = new Map<string, Path2D>();
export function badge(
  c: CanvasRenderingContext2D,
  team: Team,
  x: number,
  y: number,
  d: number,
  small = false,
) {
  c.save();
  c.translate(x - d / 2, y - d / 2);
  c.scale(d / 100, d / 100);
  c.lineJoin = "round";
  // d can be in rink feet. Use the caller's level of detail, not world size.
  for (const { path, color, width, x: dx, y: dy, scale } of crestLayers(
    team.crest,
    team.primary,
    team.secondary,
    small,
  )) {
    let shape = shapes.get(path);
    if (!shape) {
      shape = new Path2D(path);
      shapes.set(path, shape);
    }
    c.save();
    c.translate(dx, dy);
    c.scale(scale, scale);
    if (width) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke(shape);
    } else {
      c.fillStyle = color;
      c.fill(shape);
    }
    c.restore();
  }
  c.restore();
}
