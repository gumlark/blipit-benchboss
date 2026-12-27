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

/** All Rocketbox heads, including the bundled one, use the same UV layout.
 * The sampled cheek tone is linear, like Three's decoded sRGB map. Scale
 * detail relative to that reference rather than clamping the player's tint. */
export function faceMaterial(
  map: import("three").Texture,
  complexion: ColorRepresentation,
  tone: readonly number[],
  normalMap?: import("three").Texture,
) {
  const material = new MeshPhongMaterial({
    map,
    color: complexion,
    normalMap: normalMap ?? null,
    specular: 0x15161b,
    shininess: 14,
  });
  const reference = new Color(tone[0], tone[1], tone[2]);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.cheekTone = { value: reference };
    shader.vertexShader =
      "varying float faceHeight;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nfaceHeight=position.y;",
      );
    shader.fragmentShader =
      "varying float faceHeight;\nuniform vec3 cheekTone;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
#include <map_fragment>
// Exclude the eye and inside-mouth atlas tiles (as in Legends skinMaterial).
bool eye = vMapUv.x >= 0.196 && vMapUv.x <= 0.35 && vMapUv.y <= 0.155;
bool mouth = vMapUv.x <= 0.195 && vMapUv.y <= 0.38;
vec3 scan = sampledDiffuseColor.rgb;
vec3 ratio = scan / max(cheekTone,vec3(0.0001));
// Very light swatches can magnify cool shadows and the compression
// noise in dark scans. Keep texture luminance and soften that color cast.
float lift = smoothstep(1.2,5.0,diffuse.r / max(cheekTone.r,0.0001));
float detail = dot(ratio,vec3(0.50,0.40,0.10));
ratio = mix(ratio,vec3(detail),0.65 * lift);
// Keep baked contrast in shadows and soften highlights on pale complexions.
vec3 excess = max(ratio - 1.0,vec3(0.0));
vec3 skin = diffuse * (min(ratio,vec3(1.0)) + excess / (1.0 + diffuse * excess));
// Blend the photographed neck shadow into the collar in local head space.
float collar = clamp(0.66 + (faceHeight + 0.105) * 2.6,0.50,0.74);
diffuseColor.rgb = eye || mouth ? scan : mix(diffuse * collar,skin,smoothstep(-0.109,-0.066,faceHeight));
`,
      );
  };
  return material;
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
    // A transient network failure should only affect this selection.
    const { geometry, map, normalMap } = await work.catch((error: unknown) => {
      if (this.pending.get(id) === work) this.pending.delete(id);
      throw error;
    });
    if (this.closed) return;
    return new Mesh(geometry, faceMaterial(map, complexion, tone, normalMap));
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
