import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { Color, DoubleSide, Raycaster, Texture, TextureLoader, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { makeLeague } from "@blipit/league";
import { CharacterRig, Faces, Wardrobe } from "@blipit/sports-core/stage";
import { fitNeck } from "../kit";
import { skating } from "../skate";
import { uniform } from "./cloth";
import { faces } from "./faces";

const [team] = makeLeague("neck");
const p = { ...team.players[0], skin: "#edbd98" };

// Isolate the skinned neck. The collar or chin strap could hide a seam on one kit.
function portraitNeck(near: boolean) {
  const w = new Wardrobe();
  const add = w.add.bind(w);
  w.add = (g, bone, color, options) => {
    if (bone === "neck_01" && color === p.skin) add(g, bone, color, options);
    else g.dispose();
  };
  uniform({
    w,
    p,
    team,
    near,
    base: team.home,
    trim: team.secondary,
    accent: "#fdfefd",
    trousers: "#112137",
    official: false,
    line: false,
    goalie: false,
    build: 0,
    muscle: 0,
  });
  const rig = new CharacterRig();
  const neck = w.dress(rig);
  rig.apply(
    skating({
      aim: 0,
      t: 0,
      pace: 0,
      yaw: 0,
      edge: 0,
      swing: 0,
      hand: p.hand,
      goalie: false,
      official: false,
      butterfly: 0,
      check: 0,
      pose: true,
    }).body,
  );
  neck.material.side = DoubleSide;
  return { neck, head: rig.bone("head") };
}

afterEach(() => {
  vi.restoreAllMocks();
});

it.each(["near", "mid"] as const)(
  "joins the %s neck below the jaw on round and narrow faces",
  async (level) => {
    // Use the game's real scan settling and compression, without network or a WebGL context.
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(async (url) => {
      const bytes = readFileSync(new URL("../../../../public/" + url, import.meta.url));
      return loader.parseAsync(Uint8Array.from(bytes).buffer, "");
    });
    vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
    const { neck, head } = portraitNeck(level === "near");
    const scans = new Faces();
    for (const [name, tone] of [faces[5], faces[15]]) {
      const face = (await scans.make("people/" + name, p.skin, tone, level))!;
      fitNeck(face.geometry);
      face.material.side = DoubleSide;
      head.add(face);
      neck.updateMatrixWorld(true);
      neck.skeleton.update();
      for (const y of [-0.035, -0.065, -0.085, -0.125]) {
        for (let degrees = -90; degrees <= 90; degrees += 15) {
          const angle = (degrees * Math.PI) / 180;
          const origin = head.localToWorld(
            new Vector3(0.2 * Math.sin(angle), y, 0.2 * Math.cos(angle) - 0.026),
          );
          const target = head.localToWorld(new Vector3(0, y, -0.026));
          const ray = new Raycaster(origin, target.sub(origin).normalize());
          const jaw = ray.intersectObject(face, false)[0];
          const throat = ray.intersectObject(neck, false)[0];
          // Both surfaces must overlap, with the neck taking over only at the collar.
          expect(jaw.distance < throat.distance, [name, y, degrees].join(" ")).toBe(y > -0.1);
        }
      }
      head.remove(face);
      face.material.dispose();
    }
    scans.dispose();
    neck.material.dispose();
    neck.geometry.dispose();
    neck.skeleton.dispose();
  },
);

it("preserves the selected skin hue and softens upward highlights at the collar", () => {
  const { neck } = portraitNeck(true);
  const { position, normal, color } = neck.geometry.attributes;
  const skin = new Color(p.skin);
  let samples = 0;
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) < 1.56 || position.getY(i) > 1.58) continue;
    samples++;
    const shade = color.getX(i) / skin.r;
    expect(shade).toBeGreaterThan(0.6);
    expect(shade).toBeLessThan(0.71);
    expect(color.getY(i) / skin.g).toBeCloseTo(shade, 4);
    expect(color.getZ(i) / skin.b).toBeCloseTo(shade, 4);
    expect(Math.abs(normal.getY(i))).toBeLessThan(0.15);
  }
  expect(samples).toBeGreaterThan(0);
  neck.material.dispose();
  neck.geometry.dispose();
  neck.skeleton.dispose();
});
