import { BufferGeometry, Float32BufferAttribute } from "three";
import { joint, type Suit } from "./shape";

/** A separate band under the shell allows the player to dye exposed hair
 * independently of the face scan. The nape stays on the head through turns. */
export function hair(s: Suit) {
  const g = new BufferGeometry(),
    origin = joint("head");
  const n = s.near ? 64 : 32;
  const pos: number[] = [],
    shade: number[] = [],
    index: number[] = [];
  const rows = s.near ? 7 : 4;
  const seed = s.p.face * 1.72;
  for (let r = 0; r <= rows; r++) {
    const t = r / rows;
    // The ear guard opens to 34 mm behind the head joint. Sweep the
    // temple ends back as the cap narrows, leaving the scanned ears bare.
    const arc = 1.18 - 0.21 * t;
    for (let k = 0; k <= n; k++) {
      const span = (2 * k) / n - 1;
      const a = span * arc;
      const sweep = Math.sin(12 * a + seed + 1.6 * t);
      const curl = Math.cos(27 * a + seed - 1.15 * t);
      const center = Math.cos(span * 1.3);
      // The helmet's lower rim falls to -27 mm at the rear. At that
      // height the locks sit inside its 136 mm shell and turn in toward
      // the neck, exposing a stretch of skin above the shirt collar.
      const length = 0.053 + center * (0.05 + 0.006 * Math.sin(seed));
      const y = 0.038 - t * length - 0.004 * (sweep + 0.29 * curl) * t * t;
      const thickness = 0.0017 * sweep + 0.0009 * curl + 0.003 * Math.sin(t * Math.PI);
      const taper = t * t;
      const x = Math.sin(a) * (0.098 + thickness - 0.026 * taper);
      const z = -0.014 - Math.cos(a) * (0.111 + thickness - 0.023 * taper) + 0.006 * taper;
      pos.push(origin.x + x, origin.y + y, origin.z + z);
      const v = 0.78 + 0.3 * t + 0.22 * sweep + 0.09 * curl;
      shade.push(v, v, v);
      if (r && k) {
        const i = r * (n + 1) + k;
        index.push(i - n - 2, i - n - 1, i, i - n - 2, i, i - 1);
      }
    }
  }
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(shade, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  s.w.add(g, "head", s.p.hair);
}
