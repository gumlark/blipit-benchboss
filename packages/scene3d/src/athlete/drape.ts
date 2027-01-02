// Coordinates are metres in the skeleton's bind pose. Tune the silhouette
// independently of the printed panel so the stripe follows the dropped tail.
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (v: number) => {
  const x = clamp(v);
  return x * x * (3 - 2 * x);
};
const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.86);
const { cos, sin, abs } = Math;

// Height, side radius, front-to-back radius, forward offset.
const cut = [
  [0.92, 0.265, 0.201, 0.019],
  [1.01, 0.258, 0.19, 0.023],
  [1.14, 0.229, 0.165, 0.035],
  [1.25, 0.234, 0.175, 0.037],
  [1.38, 0.257, 0.191, 0.034],
  [1.455, 0.252, 0.165, 0.024],
  [1.49, 0.25, 0.151, 0.017],
  [1.52, 0.223, 0.123, 0.015],
  [1.54, 0.107, 0.1, 0.021],
];
export function drape(h: number, angle: number, build: number, muscle: number, goalie: boolean) {
  const hi = cut.findIndex((row, i) => i > 0 && row[0] >= h);
  const from = cut[hi - 1],
    to = cut[hi];
  const t = (h - from[0]) / (to[0] - from[0]);
  const at = (k: number) => from[k] + (to[k] - from[k]) * t;
  const u = sin(angle),
    v = cos(angle);
  const hip = 1 - ease((h - 0.92) / 0.22);
  const neck = ease((h - 1.48) / 0.06);
  const chest = ease((h - 1.14) / 0.23);
  const size =
    (1 - neck) * ((0.014 - 0.01 * hip) * build + 0.013 * muscle * chest + (goalie ? 0.015 : 0));
  // Gravity pulls the back lower. Gather excess cloth on the flanks,
  // keeping the middle of both print panels relatively smooth.
  const side = abs(u);
  const hem = hip * (0.02 * side ** 4 + 0.014 * v);
  // Carry the yoke almost level across the tops of the pads, sloping into the neck.
  const yoke = 0.014 * side ** 2 * ease((h - 1.455) / 0.065) * (1 - ease((h - 1.52) / 0.02));
  const y = h + hem + yoke - neck * (0.052 * Math.max(v, 0) ** 5 - 0.013 * Math.max(-v, 0));
  const waist = 1 - ease((h - 1.13) / 0.21);
  const ripple =
    (1 - neck) *
    ((0.002 + 0.006 * waist) * cos(9 * angle + 4 * h) +
      (0.003 + 0.006 * waist) * side * sin(6 * angle - 8 * h) +
      0.012 * side * ease((h - 0.97) / 0.12) * waist * sin(52 * h + 4 * v + u));
  return {
    x: curve(u) * (at(1) + size + ripple),
    y,
    z: at(3) + curve(v) * (at(2) + size + ripple),
  };
}
