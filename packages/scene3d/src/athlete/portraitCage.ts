// Adapted from gumlark/blipit-legends (GPL-3.0-only), ad8a5d525,
// packages/scene3d/scripts/characters/hockey/build_mask.py, cage().
// The brow, nose step and chin rail are in millimetres from the head
// joint. The outer ends follow this mask's deeper cheek plates.
type Point = [number, number, number];
export function portraitCage() {
  const rail = (height: number, width: number, side: number, front: number, lift: number) =>
    Array.from({ length: 33 }, (_, i): Point => {
      const angle = Math.PI * (i / 32 - 0.5);
      const v = 1 - Math.cos(angle);
      return [width * Math.sin(angle), height + lift * v, front - (front - side) * v ** 1.35];
    });
  const bars = [
    rail(-113, 43, 142, 158, 5),
    rail(-82, 83, 128, 170, 6),
    rail(-49, 91, 119, 171, 10),
    rail(-16, 97, 109, 173, 13),
    rail(45, 100, 105, 155, 2),
  ];
  const wires: Point[][] = [...bars];
  for (const sign of [-1, 1]) {
    const point = (x: number, y: number, z: number): Point => [sign * x, y, z];
    wires.push(bars.map((bar) => bar[sign === 1 ? 32 : 0]));
    wires.push([
      point(16, -113, 157),
      point(39, -83, 167),
      point(42, -78, 168),
      point(53, -19, 169),
      point(54, -13, 168),
      point(56, 1, 156),
      point(57, 6, 154),
      point(59, 45, 151),
    ]);
  }
  wires.push([
    [-24, -49, 170],
    [-14, -19, 173],
    [-11, -16, 173],
    [11, -16, 173],
    [14, -19, 173],
    [24, -49, 170],
  ]);
  return wires;
}
