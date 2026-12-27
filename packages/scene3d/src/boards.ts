import {
  HOUSE_SHAPE,
  SPONSORS,
  drawHouseSign,
  drawSponsor,
  type HouseSign,
} from "@gumlark/blipit-components/boards";

// A single painted half-rink repeats once, so a sign appears on each side.
// Work in feet. Texture pixels don't have the same aspect as a dasher.
const signs: readonly HouseSign[] = [
  "gumlark",
  "verticopolis",
  "yourAd",
  "gumlarkPlate",
  "verticopolisPlate",
  "yourAdPlate",
];
export function panelPlan(perimeter: number, height: number) {
  const count = 18,
    pitch = perimeter / 2 / count;
  return Array.from({ length: count }, (_, i) => {
    const house = i % 3 === 1 ? signs[Math.floor(i / 3)] : undefined;
    const ratio = house ? HOUSE_SHAPE[house] : 4.8;
    const h = Math.min(height * 0.9, (pitch - 0.24) / ratio);
    const w = h * ratio;
    return {
      house,
      sponsor: house ? undefined : SPONSORS[Math.floor(i / 3) * 2 + Number(i % 3 === 2)],
      rect: [(i + 0.5) * pitch - w / 2, (height - h) / 2, w, h] as const,
    };
  });
}
export function paintBoards(c: CanvasRenderingContext2D, perimeter: number, height: number) {
  c.fillStyle = "#f7f9fc";
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.save();
  c.scale((c.canvas.width * 2) / perimeter, c.canvas.height / height);
  for (const { house, sponsor, rect } of panelPlan(perimeter, height)) {
    if (house) drawHouseSign(c, house, rect);
    else if (sponsor) drawSponsor(c, sponsor, rect);
  }
  c.restore();
}
