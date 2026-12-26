/**
 * Pack one Rocketbox expression in the lazy 3D bundle. A small fitted head
 * stays available while the individual scans load and if they are offline.
 * Run node scripts/athletes/face.mjs <path to blender> [Legends checkout].
 */
import { readFileSync, writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const src = resolve(process.argv[3] ?? "../legends", "packages/scene3d");
const name = "male-adult-01";
const info = JSON.parse(
  readFileSync(join(src, "src/renderer/characters/people.json"), "utf8"),
).find((p) => p.face === name);
const base = join(src, "public/broadcast/characters/faces", name);
const bytes = readFileSync(base + ".glb");
const gltf = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
const head = gltf.scene.getObjectByName("mid");
const { position, normal, uv } = head.geometry.attributes;
const v = Buffer.alloc(position.count * 13);
for (let i = 0; i < position.count; i++) {
  const off = 13 * i;
  for (let k = 0; k < 3; k++) {
    v.writeInt16LE(Math.round(position.getComponent(i, k) * head.scale.x * 10000), off + k * 2);
    v.writeInt8(Math.round(normal.getComponent(i, k) * 127), off + 6 + k);
  }
  for (let k = 0; k < 2; k++)
    v.writeUInt16LE(Math.round(uv.getComponent(i, k) * 65535), off + 9 + k * 2);
}
const index = Buffer.from(Uint16Array.from(head.geometry.index.array).buffer);
const dir = mkdtempSync(join(tmpdir(), "ice-face-"));
const path = join(dir, "material.bin");
const size = 96;
execFileSync(
  process.argv[2] ?? "blender",
  [
    "--background",
    "--factory-startup",
    "--disable-autoexec",
    "--python-exit-code",
    "1",
    "--python-expr",
    `
import bpy
t = bpy.data.images.load(${JSON.stringify(base + ".webp")})
t.scale(${size},${size})
a = t.pixels[:]
out = bytearray()
for y in range(${size}-1,-1,-1):
    for x in range(${size}):
        for k in range(3):
            f = a[(y*${size}+x)*4+k]
            out.append(max(0,min(255,round(255*(12.92*f if f<0.0031308 else 1.055*f**(1/2.4)-.055)))))
with open(${JSON.stringify(path)},"wb") as f: f.write(out)
`,
  ],
  { stdio: "inherit" },
);
const texture = readFileSync(path);
unlinkSync(path);
rmdirSync(dir);
if (texture.length !== size * size * 3) throw Error("Incomplete face map");
writeFileSync(
  "packages/scene3d/src/athlete/reserve.json",
  JSON.stringify({
    name,
    tone: info.tone,
    size,
    position: v.toString("base64"),
    index: index.toString("base64"),
    map: texture.toString("base64"),
  }) + "\n",
);
console.log("Embedded", name, position.count, "points");
