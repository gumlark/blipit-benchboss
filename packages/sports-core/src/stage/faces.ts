// Rocketbox face loader adapted from Legends renderer/characters/assets.ts and head.ts.
import {
  BufferGeometry,
  Float32BufferAttribute,
  Mesh,
  MeshPhongMaterial,
  SRGBColorSpace,
  TextureLoader,
  Color,
  type ColorRepresentation,
} from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { REST_SKELETON } from "./skeleton";

interface Readable {
  count: number;
  itemSize: number;
  getComponent(index: number, component: number): number;
}
const unpack = (attribute: Readable, scale = 1) => {
  const { count, itemSize } = attribute,
    out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++)
    for (let k = 0; k < itemSize; k++) out[i * itemSize + k] = attribute.getComponent(i, k) * scale;
  return out;
};
const settleHead = (position: Float32Array) => {
  const out = position.slice(),
    throat = [0, 1.6, 0.03];
  for (let i = 0; i < out.length; i += 3) {
    const t = Math.min(1, Math.max(0, (out[i + 1] - 1.5) / 0.11));
    const share = t * t * (3 - 2 * t);
    for (let k = 0; k < 3; k++) out[i + k] += (out[i + k] - throat[k]) * 0.05 * share;
    out[i + 1] -= 0.022 * share;
  }
  return out;
};

/** Caller supplies a base URL without extension to the three files of a face. */
async function load(base: string, level: string) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const maps = new TextureLoader();
  const [gltf, map, normalMap] = await Promise.all([
    loader.loadAsync(base + ".glb"),
    maps.loadAsync(base + ".webp"),
    maps.loadAsync(base + "-normal.webp"),
  ]);
  map.colorSpace = SRGBColorSpace;
  const head = gltf.scene.getObjectByName(level) as Mesh;
  const src = head.geometry.attributes;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new Float32BufferAttribute(settleHead(unpack(src.position, head.scale.x)), 3),
  );
  geometry.setAttribute("normal", new Float32BufferAttribute(unpack(src.normal), 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(unpack(src.uv), 2));
  geometry.setIndex(head.geometry.index!.clone());
  const [x, y, z] = REST_SKELETON.bones.head.position;
  geometry.translate(-x, -y, -z);
  gltf.scene.traverse((node) => {
    if (node instanceof Mesh) node.geometry.dispose();
  });
  return { geometry, map, normalMap };
}

/** Per-stage cache. Identical people can share the same buffers, even with different coloring. */
export class Faces {
  private pending = new Map<string, ReturnType<typeof load>>();
  private closed = false;
  async make(
    base: string,
    complexion: ColorRepresentation,
    tone: readonly number[],
    level: "near" | "mid" | "far" = "mid",
  ) {
    const id = base + level;
    const work = this.pending.get(id) ?? load(base, level);
    this.pending.set(id, work);
    const { geometry, map, normalMap } = await work;
    if (this.closed) return;
    const tint = new Color(complexion);
    for (const [i, k] of (["r", "g", "b"] as const).entries())
      tint[k] = Math.max(0.14, Math.min(3, tint[k] / tone[i])) ** 0.78;
    const material = new MeshPhongMaterial({
      map,
      color: tint,
      normalMap,
      specular: 0x15161b,
      shininess: 14,
    });
    return new Mesh(geometry, material);
  }
  dispose() {
    this.closed = true;
    for (const work of this.pending.values())
      void work.then(
        ({ geometry, map, normalMap }) => {
          geometry.dispose();
          map.dispose();
          normalMap.dispose();
        },
        () => {},
      );
    this.pending.clear();
  }
}
