import { artwork } from "@blipit/sports-core/stage";
import { badge, contrast } from "../mark";
import { white, black, type Suit } from "./shape";

/** Front and back are separately projected from the fitted, folded sweater.
 * The white strip below both panels shades unprinted pieces in the same draw. */
export function sweater(s: Suit) {
  const { team, base, trim, accent, p, near, official } = s;
  const resolution = near ? 1 : 0.5;
  return artwork(1024 * resolution, 512 * resolution, (c) => {
    c.scale(resolution, resolution);
    c.fillStyle = "white";
    c.fillRect(0, 0, 1024, 512);
    c.fillStyle = base;
    c.fillRect(0, 0, 1024, 480);
    c.textAlign = "center";
    c.textBaseline = "middle";
    const ink = contrast(base);
    const band = (y: number, height: number, color: string) => {
      c.fillStyle = color;
      c.fillRect(0, y, 1024, height);
    };
    const letters = (
      word: string,
      x: number,
      y: number,
      size: number,
      span: number,
      outline = 3,
    ) => {
      c.save();
      c.translate(x, y);
      c.scale(1, 0.76);
      c.font = "900 " + size + "px sans-serif";
      c.lineJoin = "round";
      c.fillStyle = ink;
      c.strokeStyle = trim;
      c.lineWidth = outline;
      c.strokeText(word, 0, 0, span);
      c.fillText(word, 0, 0, span);
      c.restore();
    };
    if (official) {
      for (let k = 0; k < 1024; k += 46) {
        c.fillStyle = white;
        c.fillRect(k, 0, 22, 480);
      }
      for (const x of [175, 337, 765]) {
        c.fillStyle = black;
        c.fillRect(x - 29, 102, 58, 54);
        c.fillStyle = "#f27d2e";
        c.fillRect(x - 21, 109, 42, 6);
        letters(x === 765 ? p.number.toString() : "BL", x, 135, 24, 44, 1);
      }
      return;
    }
    if (team.sleeves === "Shoulders") {
      for (const x of [0, 512]) {
        const cap = (color: string, offset: number) => {
          c.fillStyle = color;
          c.beginPath();
          c.moveTo(x, 0);
          c.lineTo(x, 184 + offset);
          c.bezierCurveTo(x + 148, 98 + offset, x + 116, 79 + offset, x + 256, 79 + offset);
          c.bezierCurveTo(x + 396, 79 + offset, x + 364, 98 + offset, x + 512, 184 + offset);
          c.lineTo(x + 512, 0);
          c.closePath();
          c.fill();
        };
        cap(accent, 9);
        cap(trim, 0);
      }
    }
    if (team.stripes !== "Plain") {
      band(349, 43, trim);
      if (team.stripes === "Double") {
        band(336, 8, accent);
        band(397, 7, accent);
      }
    }
    switch (team.front) {
      case "City":
      case "Name": {
        const text = (
          team.front === "City" ? team.city.trim() || team.abbr : team.name
        ).toUpperCase();
        c.save();
        c.translate(256, 204);
        c.transform(1, -0.27, 0, 1, 0, 0);
        letters(text, 0, 0, 114, 310, 8);
        c.fillStyle = trim;
        c.fillRect(-145, 44, 290, 7);
        c.restore();
        break;
      }
      case "Number":
        letters(p.number.toString(), 256, 217, 253, 242, 13);
        break;
      default:
        c.save();
        // Keep the crest on the upper chest, above the stick grip in the portrait pose.
        c.translate(256, 138);
        c.scale(1, 0.66);
        badge(c, team, 0, 0, 232, !near);
        c.restore();
    }
    letters(p.name.trim().split(/\s+/).at(-1)!.toUpperCase(), 768, 110, 49, 270);
    letters(p.number.toString(), 768, 228, 272, 272, 13);
    // Shoulder numbers face outwards and stay above the elbow bend.
    for (const x of [0, 512, 1024]) letters(p.number.toString(), x, 148, 68, 78, 4);
    c.strokeStyle = "rgba(0,0,0,.17)";
    c.lineWidth = 2;
    for (const x of [117, 395, 629, 907]) {
      c.beginPath();
      c.moveTo(x, 46);
      c.lineTo(x, 420);
      c.stroke();
    }
    // Weave follows the jersey as it stretches. The smaller map has wider threads.
    for (let k = 0; k < 480; k += near ? 3 : 6) {
      band(k, 1, "rgba(0,0,0,.064)");
      band(k + 1, 1, "rgba(255,255,255,.038)");
    }
    c.fillStyle = "rgba(12,15,17,.045)";
    for (let x = 0; x < 1024; x += near ? 3 : 6) c.fillRect(x, 0, 1, 480);
  });
}
