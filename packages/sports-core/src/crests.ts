import { luminance } from "./ink";
import { whimsical, type Design } from "./mascots";
import { classic } from "./classic";
import { space } from "./space";
import { backs } from "./backs";
import type { Trim, CrestId } from "./crestIds";
const designs: Record<CrestId, Design> = {
  ...classic,
  ...space,
  ...whimsical,
  Peaks: {
    small: "M22 59L40 24L55 51L40 42L34 54L33 46Z M59 46L68 33L80 57L68 47L65 54Z",
    outline: "M7 81L40 16L55 42L68 26L94 81L61 78L50 88L36 80Z",
    accent: "M12 77L40 30L38 52L49 48L32 72L49 65L42 77L30 74Z M58 47L68 34L87 74L68 57L64 61Z",
    cut: "M25 54L40 23L54 50L39 41L35 52L33 45Z M59 44L68 31L78 52L68 45L65 51Z",
    detail: "M48 80L64 58L59 71L78 74L59 75L50 83Z",
  },
  Bolt: {
    small: "M53 15L73 14L44 48L28 53Z",
    outline: "M49 10L86 8L61 39L87 36L20 93L41 57L13 61Z",
    accent: "M54 14L78 12L49 47L76 41L34 78L52 51L23 56Z",
    cut: "M50 14L64 13L29 50L43 47L22 56Z",
    detail: "M49 55L61 50L36 73Z",
  },
  Star: {
    outline: "M53 7L63 37L93 37L68 58L77 90L49 71L20 89L31 58L7 37L39 37Z",
    accent:
      "M52 16L50 52L42 42Z M50 52L84 40L64 56Z M50 52L70 80L49 66Z M50 52L28 79L36 57Z M50 52L17 41L41 41Z",
    cut: "M52 16L60 40L50 52Z M50 52L64 56L70 80Z M50 52L49 66L28 79Z",
    detail: "M29 44L43 44L49 29L47 48Z",
  },
  Wing: {
    outline:
      "M7 17L93 12Q88 29 76 35L83 35Q77 49 65 54H71Q66 67 54 70L48 84Q29 90 24 79L30 70L42 72L47 61Q21 58 7 17Z",
    accent:
      "M14 22L85 17Q76 30 54 32L30 33L42 42L74 39Q64 51 40 51L23 37Z M32 75L50 76L46 81L30 80Z",
    cut: "M14 22L85 17L23 29Z M29 36L74 39L38 44Z M42 53L64 55L51 60Z M32 74L49 76L46 81L30 80Z",
    detail: "M54 57L63 56L50 75L45 75Z",
  },
  Crown: {
    outline: "M9 23L34 40L50 10L66 40L91 23L80 73L84 81Q50 91 16 81L20 73Z",
    accent:
      "M15 32L36 48L50 20L64 48L85 32L75 65L62 63L50 35L37 63L25 65Z M23 73Q50 68 77 73L79 78Q50 84 21 78Z",
    cut: "M50 38L58 53L50 65L42 53Z M17 36L30 46L25 55Z M83 36L70 46L75 55Z",
    detail: "M50 43L54 53L50 59Z M25 74Q50 71 75 74L50 76Z",
  },
  Wave: {
    outline:
      "M7 73Q28 4 77 19L91 33Q62 25 62 48Q63 63 92 49Q80 94 40 78Q21 71 7 82Z M66 42Q78 35 90 40L89 49Q77 55 65 51Z",
    accent: "M13 68Q34 15 76 24Q46 29 51 52Q57 77 85 57Q66 83 42 70Q24 60 13 68Z",
    cut: "M20 56Q42 15 78 26Q53 24 40 47L40 38Z M68 43Q78 38 87 42L86 48Q76 52 67 49Z",
    detail: "M24 60Q37 49 45 59Q58 77 77 66Q60 80 39 64Z",
  },
  Moon: {
    outline:
      "M65 12A40 40 0 1 0 87 69Q67 76 53 58Q37 34 65 12Z M65 35L72 20L79 35L93 42L79 49L72 64L65 49L50 42Z",
    accent: "M52 15A34 34 0 1 0 77 76Q47 86 35 61Q23 36 52 15Z",
    cut: "M51 17Q16 44 42 76Q5 48 51 17Z M66 38L72 26L76 38L88 42L76 46L72 58L67 46L56 42Z",
    detail: "M13 65Q35 68 82 48Q42 75 18 71Z",
  },
  Pine: {
    outline: "M50 7L74 38L64 37L83 58L70 57L91 80L58 77L58 91H42V77L9 80L30 57L17 58L36 37L26 38Z",
    accent: "M50 14L50 73L17 76L40 62L32 71L47 64L47 51L26 54L44 40L37 49L47 44L47 32L35 33Z",
    cut: "M50 14L66 34L50 27L35 33Z M55 35L75 54L55 47Z M55 54L82 76L55 67Z",
    detail: "M46 75L50 67L54 75V87H46Z",
  },
};

function design(name: string) {
  return Object.hasOwn(designs, name) ? designs[name as CrestId] : designs.Peaks;
}
export const crestPath = (name: string) => design(name.split("/")[0]).outline;

const frost = "#f7faff",
  ink = "#061628";

// Opposing rails keep the silhouette visible against both rink and fabric.

export function crestLayers(name: string, primary: string, secondary: string, small = false) {
  const [base, style] = name.split("/");
  const art = design(base);
  const a = luminance(primary),
    b = luminance(secondary);
  const light = a > 0.19;
  const face = light ? ink : frost;
  const edge = light ? frost : ink;
  const distinct = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 2;
  const accent = distinct ? secondary : face;
  const back =
    Object.hasOwn(backs, style) && Object.hasOwn(designs, base) ? backs[style as Trim] : undefined;
  const scale = back?.scale ?? 0.68;
  const layer = (path: string, color: string, width = 0, behind = false) => {
    const inset = back && !behind;
    const offset = (100 - scale * 100) / 2;
    return {
      path,
      color,
      width,
      x: inset ? (back.x ?? offset) : 0,
      y: inset ? (back.y ?? offset) : 0,
      scale: inset ? scale : 1,
    };
  };
  const layers = [
    layer(art.outline, face, small ? 12 : 10),
    layer(art.outline, edge, small ? 7 : 6),
    layer(art.outline, primary),
    layer(art.accent, accent),
    layer(small && art.small ? art.small : art.cut, face),
  ];
  if (!small) layers.push(layer(art.detail, distinct ? face : edge));
  if (art.ink) layers.push(layer(art.ink, edge));
  if (back)
    layers.unshift(
      layer(back.shape, face, 8, true),
      layer(back.shape, edge, 5, true),
      layer(back.shape, primary, 0, true),
      layer(back.stripe, accent, 0, true),
    );
  return layers;
}
