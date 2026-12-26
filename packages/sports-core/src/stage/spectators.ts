// CPU unpacking adapted from Legends ballpark/crowd/library.ts, faces.ts and shader.ts.
// Decode the selected tier, precompute two poses once, then animate every seat on the GPU.
import {
  BufferGeometry,
  Color,
  DataUtils,
  DataTexture,
  SRGBColorSpace,
  LinearFilter,
  LinearMipmapLinearFilter,
  Frustum,
  Matrix4,
  Quaternion,
  Sphere,
  type PerspectiveCamera,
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
/** Validate every source index before pairing the repair with the archives.
 * Changing an offline spectator pack cannot silently scramble a different rig. */
export function repairedLevels(data: ArrayBuffer, counts: number[]) {
  if (data.byteLength % 2) return;
  const words = new Uint16Array(data);
  if (words[0] !== 0x4246 || words[1] !== 1 || words[2] !== counts.length) return;
  let at = 3;
  const all: Uint16Array[][] = [];
  for (const count of counts) {
    if (words[at++] !== count) return;
    const levels: Uint16Array[] = [];
    for (let t = 0; t < 2; t++) {
      const n = words[at++];
      if (!n || n % 3 || at + n > words.length) return;
      const indices = words.subarray(at, at + n);
      if (indices.some((i) => i >= count)) return;
      at += n;
      levels.push(indices);
    }
    all.push(levels);
  }
  return at === words.length ? all : undefined;
}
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
  const [buffer, faces, cloth, patch] = await Promise.all([
    fetch(path + "/crowd.bin").then((res) => res.arrayBuffer()),
    photo(path + "/faces.webp"),
    photo(path + "/cloth.webp"),
    // Older offline installs can lack the new low-detail index. Use the intact
    // second tier there until the viewer refreshes their saved arena.
    fetch(path + "/repaired.bin")
      .then((res) => (res.ok ? res.arrayBuffer() : undefined))
      .catch(() => undefined),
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
  // The source sheets are taller than an 8192px WebGL limit. Tile square
  // faces across rows rather than relying on the driver to resize raw pixels.
  const size = faces.width,
    cols = 4,
    rows = Math.ceil(faces.height / size / cols);
  const pixels = new Uint8Array(size * size * cols * rows * 4);
  for (let y = 0; y < faces.height; y++) {
    const layer = Math.floor(y / size);
    const x = layer % cols,
      row = Math.floor(layer / cols) * size + (y % size);
    pixels.set(faces.data.subarray(y * size * 4, (y + 1) * size * 4), (row * cols + x) * size * 4);
  }
  const atlas = new DataTexture(pixels, size * cols, size * rows);
  atlas.colorSpace = SRGBColorSpace;
  atlas.magFilter = LinearFilter;
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  const repaired = patch
    ? repairedLevels(
        patch,
        h.bodies.map((b) => b.lods[1].vertices),
      )
    : undefined;
  const build = (body: number, tier: number) => {
    const l = h.bodies[body].lods[Math.min(tier, 1)];
    const pos = new Int16Array(wordsFrom(data, l.position, l.vertices, 4).buffer);
    const uv = wordsFrom(data, l.uv, l.vertices, 2);
    const skin = bytesFrom(data, l.skin, l.vertices, 4);
    const tri = repaired?.[body]?.[tier - 2] ?? wordsFrom(data, l.index, l.triangles, 3);
    // Compact each draw so a distant spectator uploads only the surviving
    // vertices in all five poses. Drop optional ballpark props as a unit.
    const source: number[] = [],
      index: number[] = [];
    const remap = new Int32Array(l.vertices).fill(-1);
    for (let k = 0; k < tri.length; k += 3) {
      if ((pos[4 * tri[k] + 3] & 31) < 16) continue;
      for (let j = 0; j < 3; j++) {
        const id = tri[k + j];
        if (remap[id] < 0) {
          remap[id] = source.length;
          source.push(id);
        }
        index.push(remap[id]);
      }
    }
    const coords: number[] = [],
      wear: number[] = [];
    for (const i of source) {
      const s = uv[2 * i] / 65536,
        t = uv[2 * i + 1] / 65536;
      const u = Math.floor(s * faces.width),
        v = Math.floor(t * faces.width);
      coords.push(((body % cols) + s) / cols, (Math.floor(body / cols) + t) / rows);
      const j = ((body * faces.width + v) * faces.width + u) * 4;
      const dyed = (pos[4 * i + 3] & 31) === 17 ? cloth.data[j] / 255 : 0;
      wear.push(dyed);
    }

    const pose = (name: string) => {
      const base = (body * h.poses.length + h.poses.indexOf(name)) * h.bones * 12;
      const points: number[] = [];
      for (const vertex of source) {
        const i = vertex * 4;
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
    geometry.setAttribute("clapOpen", pose(body % 2 ? "sit_clap_open" : "sit_clap_low_open"));
    geometry.setAttribute("clapClosed", pose(body % 2 ? "sit_clap_shut" : "sit_clap_low_shut"));
    geometry.setAttribute("disappointed", pose(body % 3 ? "sit_slump" : "sit_gasp"));
    geometry.setAttribute("dye", new Float32BufferAttribute(wear, 1));
    geometry.setAttribute("uv", new Float32BufferAttribute(coords, 2));
    geometry.setIndex(index);
    return geometry;
  };
  return { build, atlas };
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
  { build, atlas }: Awaited<ReturnType<typeof loadFans>>,
) {
  const time = { value: 0 },
    reaction = { value: -1 },
    team = { value: 0 },
    response = { value: -1 },
    support = { value: 0 },
    look = { value: 0 },
    crowd = new Group(),
    dummy = new Object3D();
  const material = new MeshBasicMaterial({ map: atlas, vertexColors: true, side: DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      float light=clamp(.07+dot(diffuseColor.rgb,vec3(.61,1.2,.19)),.38,1.52);
      diffuseColor.rgb=mix(diffuseColor.rgb,light*vColor.rgb,vColor.a);
      diffuseColor.rgb*=.76;
    `,
    );
    shader.uniforms.age = reaction;
    shader.uniforms.team = team;
    shader.uniforms.showTime = time;
    shader.uniforms.response = response;
    shader.uniforms.support = support;
    shader.uniforms.look = look;
    shader.vertexShader =
      `attribute vec3 cheer;
    attribute vec3 clapOpen;
    attribute vec3 clapClosed;
    attribute vec3 disappointed;
    attribute float dye;
    uniform float response;
    uniform float support;
    uniform float look;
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
    float since=response-.35*energy.y;
    float interest=smoothstep(0.,.29,since)*(1.-smoothstep(1.1,2.15,since));
    float happy=1.-abs(support-energy.x);
    float clap=0.5+0.5*cos(since*(21.+energy.y*5.));
    float delay=showTime*1.63+energy.y*72.;
    float quiet=smoothstep(.93,1.,sin(delay*.22))*step(.91,energy.y)*step(.01,showTime);
    vec3 seated=mix(position,mix(clapOpen,clapClosed,clap),max(happy*interest*step(.28,energy.y),quiet));
    float groan=smoothstep(.12,.61,t)*(1.-smoothstep(2.84,4.4,t))*abs(team-energy.x);
    seated=mix(seated,disappointed,max(groan,interest*(1.-happy)*.42));
    vec3 transformed=mix(seated,cheer,lift);
    transformed.x+=smoothstep(.67,1.13,position.y)*(.085*look*instanceMatrix[0][0]/3.+.019*sin(delay))*(1.-lift);
    transformed.y+=lift*.074*sin(7.*t)+.015*sin(showTime*2.+energy.y*25.);
    `,
        )
        .replace(
          "#include <color_vertex>",
          `
    vColor=vec4(instanceColor*(.75+energy.y*.46),dye);
    `,
        );
  };
  // Rebucket only after the camera has moved. One instance stream per
  // body/tier lets a close spectator use the full mesh without upgrading
  // thousands of people all the way around the arena.
  const batches = Array.from({ length: 15 }, (_, body) => {
    const people = fans.flatMap((f, i) => {
      if (Math.floor(pick(seed, i, 62) * 15) !== body) return [];
      const { x, y, z, yaw } = f.seat;
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(f.h);
      dummy.rotation.set(0, yaw + (pick(seed, i, 97) - 0.5) * 0.15, 0);
      dummy.updateMatrix();
      return [{ ...f, matrix: dummy.matrix.clone(), lag: pick(seed, i, 15) }];
    });
    const meshes = [0, 1, 2, 3].map((tier) => {
      const geo = build(body, tier);
      const energy = new InstancedBufferAttribute(new Float32Array(people.length * 2), 2);
      geo.setAttribute("energy", energy);
      const mesh = new InstancedMesh(geo, material, people.length);
      mesh.count = 0;
      // Visibility is decided per seat below, including raised hands and jumps.
      mesh.frustumCulled = false;
      crowd.add(mesh);
      return { mesh, energy };
    });
    return { people, meshes };
  });
  let x = Infinity,
    y = Infinity,
    z = Infinity,
    quality = false;
  // Reject whole spectators before they reach the GPU, including fans close
  // behind a seat camera. The spare margin covers a standing fan and the
  // camera motion allowed between rebuckets. Distances are in arena feet.
  const view = new Frustum();
  const clip = new Matrix4();
  const rotation = new Quaternion();
  const projection = new Matrix4();
  const bounds = new Sphere();
  const detail = (rich: boolean, camera: PerspectiveCamera) => {
    const eye = camera.position;
    if (
      quality === rich &&
      Math.hypot(eye.x - x, eye.y - y, eye.z - z) < 2 &&
      rotation.angleTo(camera.quaternion) < 0.024 &&
      projection.equals(camera.projectionMatrix)
    )
      return;
    ({ x, y, z } = eye);
    rotation.copy(camera.quaternion);
    projection.copy(camera.projectionMatrix);
    camera.updateMatrixWorld();
    view.setFromProjectionMatrix(clip.multiplyMatrices(projection, camera.matrixWorldInverse));
    quality = rich;
    // A telephoto lens can put the upper bowl right behind a goalie's face.
    // Scale the distance thresholds by focal length, relative to a 60° view.
    const lens = Math.max(1, camera.projectionMatrix.elements[5] / Math.sqrt(3));
    const close = ((rich ? 28 : 16) * lens) ** 2;
    const middle = ((rich ? 56 : 33) * lens) ** 2;
    const far = (75 * lens) ** 2;
    for (const { people, meshes } of batches) {
      for (const { mesh } of meshes) mesh.count = 0;
      for (const f of people) {
        const d = (f.seat.x - x) ** 2 + (f.seat.y - y) ** 2 + (f.seat.z - z) ** 2;
        bounds.center.set(f.seat.x, f.seat.y + f.h, f.seat.z);
        bounds.radius = 1.7 * f.h + 2.2 + 0.025 * Math.sqrt(d);
        if (!view.intersectsSphere(bounds)) continue;
        const level = d < close ? 0 : d < middle ? 1 : rich || d < far ? 2 : 3;
        const { mesh, energy } = meshes[level];
        const j = mesh.count++;
        mesh.setMatrixAt(j, f.matrix);
        mesh.setColorAt(j, f.shirt);
        energy.setXY(j, f.cohort >> 2, f.lag);
      }
      for (const { mesh, energy } of meshes) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        energy.needsUpdate = true;
      }
    }
  };

  return {
    crowd,
    detail,
    dispose() {
      atlas.dispose();
    },

    react(seconds: number, age: number, side: number, action = -1, teamIndex = 0, follow = 0) {
      response.value = action;
      support.value = teamIndex;
      look.value = follow;
      time.value = seconds;
      reaction.value = age;
      team.value = side;
    },
  };
}
