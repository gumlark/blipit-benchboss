/**
 * Extract the draped, already weighted garments of Blipit Legends. Run from the
 * Ice root with a sibling Legends checkout, or pass its path as the argument.
 * No paid modeler, scan downloads or network requests are needed to reproduce.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const src = resolve(process.argv[2] ?? "../legends", "packages/scene3d");
const read = (path) => JSON.parse(readFileSync(resolve(src, path), "utf8"));
const rest = read("src/motion/skeletonRest.json");
const { helpers } = read("src/renderer/characters/rig.json");
const primary = Object.keys(rest.bones);
const joints = [...primary, ...helpers.map((h) => h.name)];
const destination = "packages/scene3d/src/athlete";
mkdirSync(destination, { recursive: true });
const catalog = {};
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const convert = (part) => {
  const { geometry: g, name } = part;
  const { position: p, skinIndex: joint, skinWeight: weight, normal: n } = g.attributes;
  const vertices = Buffer.alloc(p.count * 23);
  const indices = Buffer.alloc(g.index.count * 2);
  // Preserve the direction across atlas seams. Shape deltas keep the fitted
  // athlete's mass and strength independently adjustable in the game.
  for (let i = 0; i < p.count; i++) {
    const offset = i * 23;
    for (let c = 0; c < 3; c++) {
      vertices.writeInt16LE(
        Math.round(p.getComponent(i, c) * part.scale.x * 10000),
        offset + 2 * c,
      );
      vertices.writeInt8(Math.round(n.getComponent(i, c) * 127), offset + 6 + c);
      for (const [slot, shape] of ["heavy", "power"].entries()) {
        const shapeId = part.morphTargetDictionary[shape];
        const v = g.morphAttributes.position[shapeId].getComponent(i, c) * part.scale.x;
        vertices.writeInt8(clamp(Math.round(v * 1200), -127, 127), offset + 9 + slot * 3 + c);
      }
    }
    const weights = new Map();
    const add = (key, fraction) => {
      if (!primary.includes(key)) throw Error("Unmapped helper " + key);
      weights.set(key, (weights.get(key) ?? 0) + fraction);
    };
    for (let k = 0; k < 4; k++) {
      const amount = weight.getComponent(i, k);
      if (!amount) continue;
      const key = joints[joint.getComponent(i, k)];
      const helper = helpers.find((h) => h.name === key);
      if (!helper) add(key, amount);
      else if (primary.includes(helper.parent) && helper.mode !== "grip") {
        add(helper.parent, amount * (1 - helper.share));
        add(helper.driver, amount * helper.share);
      } else add(helper.driver, amount);
    }
    const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((s, x) => s + x[1], 0);
    let sum = 0;
    for (let k = 0; k < top.length; k++) {
      const [key, amount] = top[k];
      vertices[offset + 15 + k] = primary.indexOf(key);
      const f = k === top.length - 1 ? 255 - sum : Math.floor((255 * amount) / total);
      vertices[offset + 19 + k] = f;
      sum += f;
    }
    if (sum !== 255) throw Error("Bad weight on " + name);
  }
  g.index.array.forEach((i, j) => indices.writeUInt16LE(i, j * 2));
  return { vertices: vertices.toString("base64"), indices: indices.toString("base64") };
};
for (const level of ["near", "mid"]) {
  const result = (catalog[level] = {});
  for (const [set, names] of [
    ["equipment", ["jersey", "pants", "pants_high"]],
    ["people", ["hand", "wrist", "collar"]],
  ]) {
    const data = readFileSync(
      resolve(src, "public/broadcast/characters", set + "-" + level + ".glb"),
    );
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
    for (const name of names) result[name] = convert(gltf.scene.getObjectByName(name));
  }
}
writeFileSync(destination + "/garments.json", JSON.stringify(catalog) + "\n");
console.log("Fitted wardrobe", Object.keys(catalog.near).join(", "));
