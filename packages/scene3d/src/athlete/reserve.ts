import {
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  MeshPhongMaterial,
  Mesh,
  SRGBColorSpace,
} from "three";
import { REST_SKELETON } from "@blipit/sports-core/stage";
import neutral from "./reserve.json";

function decode() {
  const unpack = (text: string) => Uint8Array.from(atob(text), (x) => x.charCodeAt(0));
  const packed = new DataView(unpack(neutral.position).buffer);
  const position: number[] = [],
    normal: number[] = [],
    uv: number[] = [];
  const origin = REST_SKELETON.bones.head.position;
  for (let off = 0; off < packed.byteLength; off += 13) {
    const y = packed.getInt16(off + 2, true) / 10000;
    const t = Math.min(1, Math.max(0, (y - 1.5) / 0.11));
    const f = t * t * (3 - 2 * t);
    for (let k = 0; k < 3; k++) {
      const v = packed.getInt16(off + k * 2, true) / 10000;
      position.push(v + (v - [0, 1.6, 0.03][k]) * 0.05 * f - (k === 1 ? 0.022 * f : 0) - origin[k]);
      normal.push(packed.getInt8(off + 6 + k) / 127);
    }
    uv.push(packed.getUint16(off + 9, true) / 65535, packed.getUint16(off + 11, true) / 65535);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(Array.from(new Uint16Array(unpack(neutral.index).buffer)));
  const rgb = unpack(neutral.map);
  const rgba = new Uint8Array(neutral.size * neutral.size * 4);
  for (let i = 0; i < neutral.size ** 2; i++) {
    rgba[4 * i] = rgb[3 * i];
    rgba[4 * i + 1] = rgb[3 * i + 1];
    rgba[4 * i + 2] = rgb[3 * i + 2];
    rgba[4 * i + 3] = 255;
  }
  const map = new DataTexture(rgba, neutral.size, neutral.size);
  map.minFilter = map.magFilter = LinearFilter;
  map.colorSpace = SRGBColorSpace;
  map.needsUpdate = true;
  return { geometry: g, map };
}
let pack: ReturnType<typeof decode> | undefined;
/** A single Rocketbox scan bundled with the rink for loading and offline use. */
export function reserveHead(complexion: string) {
  const { geometry, map } = (pack ??= decode());
  const color = new Color(complexion);
  for (const [i, k] of (["r", "g", "b"] as const).entries())
    color[k] = Math.max(0.15, Math.min(3, color[k] / neutral.tone[i])) ** 0.78;
  const mesh = new Mesh(
    geometry,
    new MeshPhongMaterial({ map, color, shininess: 14, specular: 0x15161b }),
  );
  mesh.name = "Bundled head";
  return mesh;
}
