/** NHL sheet, in feet from center ice. Shared by the classic drawing and the 3D ice. */

export const RINK = {
  length: 200,
  width: 85,
  corner: 28,
  blue: 25,
  goalLine: 89,
  centerRadius: 15,
  faceoffRadius: 15,
  crease: 6,
};

export const FACEOFFS = [
  { x: 20, y: 22 },
  { x: 20, y: -22 },
  { x: -20, y: 22 },
  { x: -20, y: -22 },
  { x: 69, y: 22 },
  { x: 69, y: -22 },
  { x: -69, y: 22 },
  { x: -69, y: -22 },
];
