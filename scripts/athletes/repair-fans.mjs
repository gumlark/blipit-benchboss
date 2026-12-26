// Rebuild the two distant detail levels using the intact nearby Microsoft
// Rocketbox scans from Legends. See public/people/fans/LICENSE.txt (MIT).
// Run with Node 24 from the repository root: node scripts/athletes/repair-fans.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import console from "node:console";
import { gunzipSync } from "node:zlib";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";
import { wordsFrom } from "../../packages/sports-core/src/stage/unpack.ts";

const path = "public/people/fans/";
const crowd = readFileSync(path + "crowd.bin");
const data = 8 + crowd.readUInt32LE(4);
const h = JSON.parse(crowd.subarray(8, data));
const raw = gunzipSync(crowd.subarray(data));
await MeshoptSimplifier.ready;
const records = [0x4246, 1, h.bodies.length];
for (const { name, lods } of h.bodies) {
  const m = lods[1];
  const bind = new Int16Array(wordsFrom(raw, m.position, m.vertices, 4).buffer);
  const index = wordsFrom(raw, m.index, m.triangles, 3);
  const tex = wordsFrom(raw, m.uv, m.vertices, 2);
  const uv = Float32Array.from(tex, (n) => n / 65535);
  const position = Float32Array.from(bind, (n) => n / h.unitsPerMetre);
  // Keep each head and body together. Simplifying UV islands separately
  // loses triangles where neighbouring panels meet, especially the torso.
  function simplify(part, target) {
    const triangles = [];
    for (let j = 0; j < index.length; j += 3) {
      if ((bind[4 * index[j] + 3] & 31) === part)
        triangles.push(index[j], index[j + 1], index[j + 2]);
    }
    const [kept] = MeshoptSimplifier.simplifyWithAttributes(
      Uint32Array.from(triangles),
      position,
      4,
      uv,
      2,
      part === 16 ? [1.25, 1.25] : [0.24, 0.24],
      null,
      target * 3,
      1,
      ["Permissive"],
    );
    const edge = new Map();
    const vertex = (i) => bind.slice(i * 4, i * 4 + 3).join(",");
    for (let j = 0; j < kept.length; j += 3) {
      for (let i = 0; i < 3; i++) {
        const key = [vertex(kept[j + i]), vertex(kept[j + ((i + 1) % 3)])].sort().join("|");
        edge.set(key, (edge.get(key) ?? 0) + 1);
      }
    }
    const open = [...edge.values()].filter((v) => v === 1).length;
    if (!kept.length || open > 28) throw Error(name + " disconnected " + part + " " + open);
    return kept;
  }
  records.push(m.vertices);
  for (const [face, body] of [
    [72, 132],
    [42, 84],
  ]) {
    const a = simplify(h.parts.head, face),
      b = simplify(h.parts.body, body);
    records.push(a.length + b.length, ...a, ...b);
  }
}
writeFileSync(path + "repaired.bin", Buffer.from(Uint16Array.from(records).buffer));
console.log(h.bodies.length, "spectators,", 2 * records.length, "bytes");
