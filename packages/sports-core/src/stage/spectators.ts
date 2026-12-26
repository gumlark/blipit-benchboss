// CPU unpacking adapted from Legends ballpark/crowd/library.ts, faces.ts and shader.ts.
// Decode the selected tier, precompute two poses once, then animate every seat on the GPU.
import {
  BufferGeometry,
  Color,
  DataUtils,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  DoubleSide,
} from "three";
import { bytesFrom, inflate, wordsFrom } from "./unpack";
import { pick } from "./scenery";

type Model = {
  vertices: number;
  triangles: number;
  index: number;
  skin: number;
  position: number;
  uv: number;
};
type Layout = {
  version: number;
  bones: number;
  poses: string[];
  matrices: number;
  unitsPerMetre: number;
  bodies: { lods: Model[]; cloth: number }[];
};
async function photo(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const pen = canvas.getContext("2d");
  if (!pen) throw Error("No picture");
  pen.drawImage(image, 0, 0);
  return pen.getImageData(0, 0, image.width, image.height);
}
export async function loadFans(path: string) {
  const [buffer, faces, cloth] = await Promise.all([
    fetch(path + "/crowd.bin").then((res) => res.arrayBuffer()),
    photo(path + "/faces.webp"),
    photo(path + "/cloth.webp"),
  ]);
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x43504c42) throw Error("Wrong crowd file");
  const n = view.getUint32(4, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, n))) as Layout;
  if (h.version !== 6) throw Error("Unknown spectator format");
  const data = await inflate(new Uint8Array(buffer, 8 + n));
  const mat = Float32Array.from(
    wordsFrom(data, h.matrices, h.bodies.length * h.poses.length, h.bones * 12),
    DataUtils.fromHalfFloat,
  );
  return (body: number, close = false) => {
    const { lods } = h.bodies[body];
    const l = lods[close ? 1 : 2];
    const pos = new Int16Array(wordsFrom(data, l.position, l.vertices, 4).buffer);
    const uv = wordsFrom(data, l.uv, l.vertices, 2);
    const skin = bytesFrom(data, l.skin, l.vertices, 4);
    const tri = wordsFrom(data, l.index, l.triangles, 3);
    const paint: number[] = [],
      wear: number[] = [],
      index: number[] = [];
    const shade = new Color();
    for (let i = 0; i < l.vertices; i++) {
      const u = Math.floor((uv[2 * i] * faces.width) / 65536);
      const v = Math.floor((uv[2 * i + 1] * faces.width) / 65536);
      const j = ((body * faces.width + v) * faces.width + u) * 4;
      const dyed = (pos[4 * i + 3] & 31) === 17 ? cloth.data[j] / 255 : 0;
      shade
        .setRGB(faces.data[j] / 255, faces.data[j + 1] / 255, faces.data[j + 2] / 255)
        .convertSRGBToLinear();
      wear.push(dyed);
      paint.push(shade.r, shade.g, shade.b);
    }
    for (let k = 0; k < tri.length; k += 3) {
      if ((pos[4 * tri[k] + 3] & 31) >= 16) index.push(tri[k], tri[k + 1], tri[k + 2]);
    }
    const pose = (name: string) => {
      const base = (body * h.poses.length + h.poses.indexOf(name)) * h.bones * 12;
      const points: number[] = [];
      for (let i = 0; i < l.vertices * 4; i += 4) {
        const weight = skin[i + 2] / 255;
        for (let axis = 0; axis < 3; axis++) {
          const m = base + axis * 4;
          const apply = (b: number) => {
            const o = m + b * 12;
            return (
              (mat[o] * pos[i] + mat[o + 1] * pos[i + 1] + mat[o + 2] * pos[i + 2]) /
                h.unitsPerMetre +
              mat[o + 3]
            );
          };
          points.push(weight * apply(skin[i]) + (1 - weight) * apply(skin[i + 1]));
        }
      }
      return new Float32BufferAttribute(points, 3);
    };
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      pose(["sit", "sit_lap", "sit_back", "sit_forward", "sit_arms_folded"][body % 5]),
    );
    geometry.setAttribute(
      "cheer",
      pose(["arms_up", "jump", "stand_clap_open", "arms_up_low"][body % 4]),
    );
    geometry.setAttribute("dye", new Float32BufferAttribute(wear, 1));
    geometry.setAttribute("color", new Float32BufferAttribute(paint, 3));
    geometry.setIndex(index);
    return geometry;
  };
}

type Supporter = {
  seat: { x: number; y: number; z: number; yaw: number };
  cohort: number;
  shirt: Color;
  h: number;
};
export function fillSeats(
  fans: Supporter[],
  seed: number,
  read: (n: number, close?: boolean) => BufferGeometry,
) {
  const time = { value: 0 },
    reaction = { value: -1 },
    team = { value: 0 },
    crowd = new Group(),
    dummy = new Object3D();
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.age = reaction;
    shader.uniforms.team = team;
    shader.uniforms.showTime = time;
    shader.vertexShader =
      `attribute vec3 cheer;
    attribute float dye;
    attribute vec2 energy;
    uniform float age;
    uniform float team;
    uniform float showTime;
    ` +
      shader.vertexShader
        .replace(
          "#include <begin_vertex>",
          `
    float t=age-energy.y*0.55;
    float lift=smoothstep(0.,.37,t)*(1.-smoothstep(3.3,4.9,t))*(1.-abs(team-energy.x));
    vec3 transformed=mix(position,cheer,lift);
    transformed.y+=lift*.074*sin(7.*t)+.015*sin(showTime*2.+energy.y*25.);
    `,
        )
        .replace(
          "#include <color_vertex>",
          `
    float light=clamp(dot(color,vec3(.61,1.2,.19)),.5,1.57);
    vColor=vec4(.62*mix(color,light*instanceColor,dye),1.);
    `,
        );
  };
  // Split by body model and seating block so unseen parts of the crowd are culled together.
  for (let b = 0; b < 15; b++) {
    const base = read(b),
      near = read(b, true);
    for (let section = 0; section < 5; section++) {
      const group = fans.filter(
        (f, i) =>
          Math.floor(pick(seed, i, 62) * 15) === b &&
          (f.seat.y < 3 || (f.seat.y < 12 && f.seat.z > 39 && Math.abs(f.seat.x) < 100)
            ? 4
            : Number(f.seat.x > 0) * 2 + Number(f.seat.z > 0)) === section,
      );
      if (!group.length) continue;
      const geometry = (section === 4 ? near : base).clone();
      const data: number[] = [];
      const mesh = new InstancedMesh(geometry, material, group.length);
      for (const [j, f] of group.entries()) {
        dummy.position.set(f.seat.x, f.seat.y, f.seat.z);
        dummy.scale.setScalar(f.h);
        dummy.rotation.set(0, f.seat.yaw, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(j, dummy.matrix);
        mesh.setColorAt(j, f.shirt);
        data.push(f.cohort >> 2, pick(seed, j, b));
      }
      geometry.setAttribute("energy", new InstancedBufferAttribute(new Float32Array(data), 2));
      crowd.add(mesh);
    }
    base.dispose();
    near.dispose();
  }
  return {
    crowd,
    react(seconds: number, age: number, side: number) {
      time.value = seconds;
      reaction.value = age;
      team.value = side;
    },
  };
}
