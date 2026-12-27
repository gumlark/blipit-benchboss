import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import {
  Color,
  type Mesh,
  MeshPhongMaterial,
  ShaderLib,
  SRGBColorSpace,
  Scene,
  Texture,
  TextureLoader,
  type WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { makeLeague } from "@blipit/league";
import { Faces, recycle } from "@blipit/sports-core/stage";
import { athlete } from "../kit";
import { faces } from "./faces";
import { reserveHead } from "./reserve";
import bundled from "./reserve.json";

// The sweater needs a browser canvas. Keep the real rig, head and scan loader.
vi.mock("./weave", () => ({ sweater: () => undefined }));
const amber = "#b87951",
  ivory = "#f9d9b6";
const [six, tone] = faces[5];
const base = "/people/" + six;

function scans(wait?: (url: string) => Promise<void>) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async (url) => {
    const texture = new Texture<HTMLImageElement>();
    texture.name = url;
    return texture;
  });
  return vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(async (url) => {
    await wait?.(url);
    const file = new URL("../../../../public" + url, import.meta.url);
    return loader.parseAsync(Uint8Array.from(readFileSync(file)).buffer, "");
  });
}

// Exercise the hook against the installed Three Phong source without a GPU.
function shaderFor(material: MeshPhongMaterial) {
  const shader = { ...ShaderLib.phong, uniforms: {} } as Parameters<
    typeof material.onBeforeCompile
  >[0];
  material.onBeforeCompile(shader, {} as WebGLRenderer);
  expect(shader.vertexShader).toMatch(/faceHeight\s*=\s*position\.y/);
  expect(shader.fragmentShader).toContain("uniform vec3 cheekTone");
  return shader;
}

afterEach(() => {
  vi.restoreAllMocks();
});

it("shares Face 6 scan data but keeps each player's tint and the bundled reference separate", async () => {
  const loads = scans();
  const stage = new Faces();
  const skins = [amber, ivory];
  const heads = await Promise.all(skins.map((skin) => stage.make(base, skin, tone, "near")));
  const fallback = skins.map(reserveHead);
  try {
    expect(loads).toHaveBeenCalledTimes(1);
    expect(heads[0]!.geometry).toBe(heads[1]!.geometry);
    expect(heads[0]!.material.map).toBe(heads[1]!.material.map);
    expect(heads[0]!.material.normalMap).toBe(heads[1]!.material.normalMap);
    const references = new Set<Color>();
    for (const [index, skin] of skins.entries()) {
      const scan = heads[index]!.material;
      const reserve = fallback[index].material;
      expect(scan.map?.name).toBe(base + ".webp");
      expect(scan.normalMap?.name).toBe(base + "-normal.webp");
      expect(reserve.normalMap).toBeNull();
      expect(scan.specular).toEqual(reserve.specular);
      expect(scan.shininess).toBe(reserve.shininess);
      for (const material of [scan, reserve]) {
        expect(material.map?.colorSpace).toBe(SRGBColorSpace);
        expect(material.color).toEqual(new Color(skin));
        const shader = shaderFor(material);
        const reference = shader.uniforms.cheekTone.value as Color;
        expect(reference.toArray()).toEqual(material === scan ? tone : bundled.tone);
        references.add(reference);
      }
    }
    expect(references.size).toBe(4);
    heads[0]!.material.color.set("black");
    expect(heads[1]!.material.color).toEqual(new Color(ivory));
    expect(fallback[0].material.color).toEqual(new Color(amber));
  } finally {
    for (const head of [...heads, ...fallback]) head?.material.dispose();
    stage.dispose();
  }
});

it("keeps the selected tone offline and retries the same face in the same editor", async () => {
  let offline = true;
  const loads = scans(async () => {
    if (offline) throw new Error("Offline");
  });
  const [team] = makeLeague();
  const stage = new Faces();
  const requests = vi.spyOn(stage, "make");
  const first = athlete(
    team,
    { ...team.players[0], face: 5, skin: amber },
    false,
    stage,
    vi.fn(),
    false,
    true,
  );
  try {
    await expect(requests.mock.results[0].value).rejects.toThrow("Offline");
    const fallback = first.head.getObjectByName("Bundled head") as Mesh;
    expect(fallback.material).toHaveProperty("color", new Color(amber));
    offline = false;
    const second = await stage.make(base, ivory, tone, "near");
    expect(loads).toHaveBeenCalledTimes(2);
    expect(second?.material.color).toEqual(new Color(ivory));
    second?.material.dispose();
  } finally {
    recycle(first.root);
    stage.dispose();
  }
});

it("keeps the newest rotated portrait when a retired rig's face resolves last", async () => {
  const slow = Promise.withResolvers<void>();
  scans(async (url) => {
    if (url === base + ".glb") await slow.promise;
  });
  const [team] = makeLeague();
  const stage = new Faces();
  const scene = new Scene();
  const requests = vi.spyOn(stage, "make");
  const refresh = vi.fn();
  const select = (face: number, skin: string) =>
    athlete(team, { ...team.players[0], face, skin }, false, stage, refresh, false, true);
  const previous = select(5, amber);
  scene.add(previous.root);
  previous.root.removeFromParent();
  recycle(previous.root);
  const current = select(15, ivory);
  scene.add(current.root);
  current.root.rotation.y = Math.PI / 4;
  try {
    const fallback = current.head.getObjectByName("Bundled head") as Mesh;
    expect(fallback.material).toHaveProperty("color", new Color(ivory));
    await requests.mock.results[1].value;
    const head = current.head.getObjectByName(faces[15][0]) as Mesh;
    expect(head.material).toHaveProperty("color", new Color(ivory));
    expect(current.head.getObjectByName("Bundled head")).toBeUndefined();
    expect(refresh).toHaveBeenCalledTimes(1);
    const dispose = vi.spyOn(MeshPhongMaterial.prototype, "dispose");
    slow.resolve();
    const request = requests.mock.results[0];
    if (request.type !== "return") throw new Error("The first face never started loading");
    const late = await request.value;
    expect(dispose.mock.contexts).toContain(late?.material);
    expect(previous.head.getObjectByName(six)).toBeUndefined();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(current.head.getObjectByName(six)).toBeUndefined();
    expect(current.head.getObjectByName(faces[15][0])).toBe(head);
    expect(current.root.rotation.y).toBeCloseTo(Math.PI / 4);
  } finally {
    slow.resolve();
    current.root.removeFromParent();
    recycle(current.root);
    stage.dispose();
  }
});

it("discards an unfinished scan and its two textures when the stage closes", async () => {
  const slow = Promise.withResolvers<void>();
  scans(() => slow.promise);
  const dispose = vi.spyOn(Texture.prototype, "dispose");
  const stage = new Faces();
  const pending = stage.make(base, amber, tone, "near");
  stage.dispose();
  slow.resolve();
  await expect(pending).resolves.toBeUndefined();
  expect(dispose).toHaveBeenCalledTimes(2);
});
