import type { Team } from "@blipit/league";
import { Color } from "three";
export const contrast = (hex: string) => {
  const { r, g, b } = new Color(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "#061628" : "#f7faff";
};
import { crestPath } from "@blipit/sports-core/stage";
export function badge(c: CanvasRenderingContext2D, team: Team, x: number, y: number, d: number) {
  c.save();
  c.translate(x - d / 2, y - d / 2);
  c.scale(d / 100, d / 100);
  c.beginPath();
  c.arc(50, 50, 48, 0, Math.PI * 2);
  c.fillStyle = team.primary;
  c.fill();
  c.strokeStyle = team.secondary;
  c.lineWidth = 5;
  c.stroke();
  c.translate(10, 10);
  c.scale(0.8, 0.8);
  c.fillStyle = contrast(team.primary);
  c.fill(new Path2D(crestPath(team.crest)));
  c.restore();
}
