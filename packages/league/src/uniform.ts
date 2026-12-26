import type { Team } from "./types";

const linear = (s: string) => {
  const v = parseInt(s, 16) / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const channels = (s: string) => [
  linear(s.slice(1, 3)),
  linear(s.slice(3, 5)),
  linear(s.slice(5, 7)),
];
function difference(left: string, right: string) {
  const [r, g, b] = channels(left),
    [x, y, z] = channels(right);
  // Value carries extra weight, especially for two dark sweaters.
  const value = Math.abs(0.213 * (r - x) + 0.715 * (g - y) + 0.072 * (b - z));
  return value + 0.24 * Math.hypot(r - x, g - y, b - z);
}
/** Keep match clothing separate from a team's saved design and its historical revision. */
export function matchUniforms(teams: readonly Team[]): [Team, Team] {
  const [visitor, home] = teams;
  if (difference(visitor.away, home.home) >= 0.34) return [visitor, home];
  const choices = [visitor.home, visitor.primary, visitor.secondary, "#f6f9fd", "#102034"];
  const away =
    choices.find((color) => difference(color, home.home) >= 0.44) ??
    choices.reduce((a, b) => (difference(a, home.home) > difference(b, home.home) ? a : b));
  return [{ ...visitor, away }, home];
}
