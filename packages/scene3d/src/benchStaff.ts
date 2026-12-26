import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  SphereGeometry,
  Mesh,
  MeshPhongMaterial,
  type ColorRepresentation,
} from "three";
import { CharacterRig, Wardrobe, type Faces, type BodyPose } from "@blipit/sports-core/stage";
import type { Frame } from "@blipit/engine";
import type { Team } from "@blipit/league";
import { faces as portraits } from "./athlete/faces";
import { hands } from "./athlete/cloth";
import { along, joint, loft, smooth, type Ring } from "./athlete/shape";

const roles = ["Assistant coach", "Head coach", "Team manager"] as const;
const shirts = ["#f3f6fc", "#e7ecff", "#c7d7ec"];
const cloth = ["#283446", "#20222f", "#403c42", "#3b4148", "#15243d", "#253341"];
const faceIndex = [2, 21, 7, 16, 19, 1];
const sole = "#12141c";
const chest = "spine_03";
type Strip = [y: number, left: number, right: number, z: number][];

// Tailoring coordinates use the same meter-scale bind pose as the dressed
// players. Layered strips fold around the front of the chest.
function panel(w: Wardrobe, rows: Strip, ink: ColorRepresentation) {
  const v: number[] = [],
    tri: number[] = [];
  rows.forEach(([y, l, r, z], i) => {
    const a = 2 * i;
    for (const x of [l, r]) v.push(x, y, z - x * x * 1.55);
    if (i) tri.push(a - 2, a - 1, a, a - 1, a + 1, a);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(v, 3));
  g.setIndex(tri);
  g.computeVertexNormals();
  w.add(g, chest, ink);
}

function suit(team: Team, role: number, side: number, skin: string, rig: CharacterRig) {
  const k = 3 * side + role;
  const w = new Wardrobe();
  const base = cloth[k],
    shirt = shirts[role],
    broad = [0.97, 1.085, 1][role];
  const satin = new Color(base).multiplyScalar(1.75);
  const trim = role === 2 ? team.secondary : team.primary;
  const torso: Ring[] = [
    [0.867, 0.21, 0.128, 0.002, 0, 0.76],
    [0.877, 0.211, 0.128, 0.003],
    [0.96, 0.204, 0.126, 0.004],
    [1.065, 0.175, 0.127, 0.004],
    [1.147, 0.164, 0.119, 0.005, 0, 0.88],
    [1.222, 0.17, 0.122, 0.007],
    [1.305, 0.186, 0.132, 0.011],
    [1.392, 0.206, 0.139, 0.013],
    [1.465, 0.235, 0.115, 0.014],
    [1.492, 0.237, 0.104, 0.017],
    [1.52, 0.185, 0.095, 0.022],
    [1.548, 0.093, 0.073, 0.022],
  ];
  const coat = loft(torso, 20, 0.88, (v, r, a) => {
    v.x *= broad;
    if (r <= 3 && v.z > 0) {
      v.y += 0.06 * (1 - r / 3) * Math.max(0, 1 - Math.abs(v.x) * 13);
      v.z += 0.004 * Math.cos(a * 12);
    }
  });
  w.add(coat, chest, base, { pair: "pelvis", weight: (_x, y) => 1 - smooth((y - 0.965) / 0.31) });
  w.add(
    loft([
      [1.49, 0.075, 0.066, 0.02],
      [1.574, 0.064, 0.068, 0.024],
      [1.644, 0.062, 0.06, 0.02],
    ]),
    "neck_01",
    skin,
  );
  w.add(
    loft(
      [
        [1.49, 0.092, 0.086, 0.02],
        [1.554, 0.077, 0.076, 0.023],
        [1.564, 0.071, 0.07, 0.022],
      ],
      16,
    ),
    "neck_01",
    shirt,
  );
  panel(
    w,
    [
      [1.233, -0.005, 0.005, 0.137],
      [1.32, -0.053, 0.053, 0.155],
      [1.389, -0.073, 0.073, 0.163],
      [1.473, -0.082, 0.082, 0.143],
      [1.542, -0.067, 0.067, 0.113],
    ],
    shirt,
  );
  panel(
    w,
    [
      [1.21, -0.009, 0.009, 0.139],
      [1.285, -0.027, 0.027, 0.155],
      [1.398, -0.019, 0.019, 0.169],
      [1.488, -0.013, 0.013, 0.149],
    ],
    trim,
  );
  panel(
    w,
    [
      [1.47, -0.012, 0.012, 0.155],
      [1.509, -0.028, 0.028, 0.142],
      [1.518, -0.023, 0.023, 0.132],
    ],
    trim,
  );
  for (const f of [-1, 1]) {
    const fold = (rows: Strip, tone: ColorRepresentation) =>
      panel(
        w,
        rows.map(([y, l, r, z]) => [y, ...(f > 0 ? [l, r] : [-r, -l]), z] as Strip[number]),
        tone,
      );
    fold(
      [
        [1.438, 0.046, 0.049, 0.16],
        [1.476, 0.012, 0.069, 0.149],
        [1.52, 0.011, 0.078, 0.129],
        [1.55, 0.058, 0.074, 0.113],
      ],
      shirt,
    );
    fold(
      [
        [1.166, 0.004, 0.011, 0.136],
        [1.255, 0.026, 0.051, 0.151],
        [1.328, 0.046, 0.091, 0.165],
        [1.395, 0.059, 0.132, 0.172],
        [1.439, 0.07, 0.15, 0.162],
        [1.463, 0.076, 0.105, 0.151],
      ],
      satin,
    );
    fold(
      [
        [1.436, 0.064, 0.071, 0.164],
        [1.476, 0.071, 0.147, 0.151],
        [1.542, 0.07, 0.093, 0.12],
      ],
      satin,
    );
    fold(
      [
        [1.039, 0.062, 0.152, 0.135],
        [1.068, 0.061, 0.157, 0.138],
      ],
      satin,
    );
    const leg = f === 1 ? "l" : "r",
      upper = `upperarm_${leg}` as const,
      elbow = `lowerarm_${leg}` as const;
    const hip = `thigh_${leg}` as const,
      knee = `calf_${leg}` as const,
      shoe = `foot_${leg}` as const;
    const a = joint(upper),
      b = joint(elbow),
      c = joint(`hand_${leg}` as const);
    w.add(
      new SphereGeometry(0.069, 12, 9).scale(0.98, 1.02, 1.12).translate(a.x, a.y - 0.012, a.z),
      upper,
      base,
    );
    w.add(
      along(
        loft([
          [-0.06, 0.064, 0.073],
          [0.18, 0.071, 0.075],
          [0.68, 0.066, 0.068],
          [0.95, 0.063, 0.064, 0, 0, 0.84],
          [1.16, 0.061, 0.059],
        ]),
        a,
        b,
      ),
      upper,
      base,
    );
    w.add(
      along(
        loft([
          [-0.145, 0.063, 0.064],
          [0.03, 0.067, 0.069, 0, 0, 0.77],
          [0.145, 0.065, 0.068],
          [0.55, 0.058, 0.06],
          [0.908, 0.05, 0.053],
          [0.932, 0.053, 0.055, 0, 0, 0.77],
        ]),
        b,
        c,
      ),
      elbow,
      base,
    );
    w.add(
      along(
        loft([
          [0.9, 0.048, 0.047],
          [1, 0.047, 0.047],
        ]),
        b,
        c,
      ),
      elbow,
      shirt,
    );
    const thigh = joint(hip),
      shin = joint(knee),
      ankle = joint(shoe);
    w.add(
      along(
        loft([
          [-0.06, 0.079, 0.093],
          [0.15, 0.088, 0.101],
          [0.62, 0.081, 0.086],
          [0.94, 0.074, 0.079],
          [1.1, 0.073, 0.073],
        ]),
        thigh,
        shin,
      ),
      hip,
      base,
    );
    w.add(
      along(
        loft([
          [-0.08, 0.077, 0.079],
          [0.17, 0.079, 0.078],
          [0.62, 0.069, 0.068],
          [0.82, 0.065, 0.069, 0, 0, 0.8],
          [0.875, 0.071, 0.069],
          [0.91, 0.065, 0.07, 0, 0, 0.83],
          [0.982, 0.072, 0.074],
        ]),
        shin,
        ankle,
      ),
      knee,
      base,
    );
    const foot = loft(
      [
        [0, 0.049, 0.136, 0.064],
        [0.024, 0.053, 0.141, 0.066],
        [0.047, 0.051, 0.14, 0.063],
        [0.057, 0.049, 0.126, 0.054],
        [0.098, 0.047, 0.076, 0.005],
        [0.128, 0.041, 0.054, -0.003],
      ],
      14,
      0.73,
    );
    w.add(foot.translate(ankle.x, 0, ankle.z), shoe, sole);
  }
  for (const y of [1.17, 1.103])
    w.add(new SphereGeometry(0.011, 7, 5).translate(0.003, y, 0.139), chest, sole);
  panel(
    w,
    [
      [1.357, 0.088, 0.157, 0.165],
      [1.371, 0.094, 0.15, 0.168],
      [1.386, 0.11, 0.132, 0.17],
    ],
    shirt,
  );
  w.add(new SphereGeometry(0.011, 7, 5).translate(0.096, 1.43, 0.15), chest, team.secondary);
  hands({
    w,
    team,
    p: { ...team.players[0], skin },
    base,
    trim,
    accent: shirt,
    trousers: base,
    goalie: false,
    official: false,
    line: false,
    near: false,
    build: 0,
    muscle: 0,
  });
  if (role === 2) {
    // Slightly tilted strategy board, paper, clip, rail markings and pencil.
    function card(
      x: number,
      y: number,
      z: number,
      wide: number,
      tall: number,
      deep: number,
      color: string,
    ) {
      const board = new BoxGeometry(wide, tall, deep)
        .translate(x, y, z)
        .rotateX(0.87)
        .translate(0, 1.22, 0.298);
      w.add(board, chest, color);
    }
    card(0, 0, 0, 0.31, 0.222, 0.018, "#182f48");
    card(0, 0.097, 0, 0.097, 0.027, 0.04, "#98a5af");
    for (const side of [-1, 1]) {
      card(0, 0, side * 0.011, 0.293, 0.205, 0.008, "#eef1f5");
      for (const x of [-0.081, 0, 0.081])
        card(x, 0, side * 0.016, 0.005, 0.17, 0.003, x ? "#2b73a6" : "#b24b59");
    }
    card(-0.131, -0.005, -0.029, 0.011, 0.154, 0.01, "#f4af1b");
  }
  return w.dress(rig);
}

function stance(role: number): BodyPose {
  const lead = role === 1,
    board = role === 2;
  return {
    pelvis: [0, 0.982, 0],
    pelvisRot: [0, 0, 0],
    chestRot: [0, board ? 0.081 : 0.032, 0],
    headRot: [0, 0, 0],
    footL: [0.179, 0.093, lead ? 0.033 : -0.037],
    footR: [-0.179, 0.093, lead ? -0.052 : 0.06],
    kneeL: [0.22, 0, 1],
    kneeR: [-0.22, 0, 1],
    footRotL: [0.19, 0],
    footRotR: [-0.19, 0],
    elbowL: [1, -1, -0.3],
    elbowR: [-1, -1, -0.3],
    handL: board ? [0.16, 1.19, 0.27] : lead ? [-0.128, 1.297, 0.218] : [0.228, 1.04, 0.031],
    handR: board ? [-0.155, 1.244, 0.302] : lead ? [0.146, 1.19, 0.163] : [-0.16, 1.319, 0.347],
    palmL: lead ? [0, 0, -1] : [-1, 0, 0],
    palmR: board ? [1, 0, 0] : lead ? [0, 0, -1] : [0, -1, 0],
    handDirL: board ? [-0.65, 0, 0.4] : lead ? [-1, 0.29, -0.3] : [0, -1, 0.1],
    handDirR: board ? [0.58, 0.1, 0.43] : lead ? [1, 0.4, -0.25] : [0.3, 0.16, 1],
    gripL: board ? 0.54 : lead ? 0.45 : 0.34,
    gripR: board ? 0.51 : lead ? 0.5 : 0.19,
  };
}

export function benchStaff(teams: readonly Team[], faces: Faces, refresh: () => void) {
  const group = new Group();
  group.name = "Bench staff";
  const staff = teams.flatMap((team, side) =>
    roles.map((role, i) => {
      const k = side * 3 + i;
      const [id, tone] = portraits[faceIndex[k]];
      const skin = "#" + new Color().fromArray(tone).getHexString();
      const rig = new CharacterRig();
      const body = suit(team, i, side, skin, rig);
      body.name = team.abbr + " " + role;
      rig.apply(stance(i));
      body.computeBoundingSphere();
      if (body.boundingSphere) body.boundingSphere.radius += 0.32;
      body.frustumCulled = true;
      const root = new Group();
      root.name = body.name;
      root.position.set((side ? 19 : -19) + (i - 1) * 5.7, 0, -48.6);
      root.rotation.y = (side ? -0.21 : 0.21) + (1 - i) * 0.11;
      root.scale.setScalar([0.984, 1.026, 0.974, 0.963, 1.015, 0.998][k] / 0.3048);
      root.add(body);
      group.add(root);
      const head = rig.bone("head"),
        spine = rig.bone(chest);
      const spare = new Group();
      spare.name = "Head fallback";
      const face = new Mesh(
        new SphereGeometry(0.099, 10, 8),
        new MeshPhongMaterial({ color: skin }),
      );
      face.scale.set(0.93, 1.29, 1.02);
      const hair = new Mesh(
        new SphereGeometry(0.096, 10, 6, 0, Math.PI * 2, 0, 1.26),
        new MeshPhongMaterial({ color: i === 1 ? "#63584e" : "#2c221c" }),
      );
      hair.position.set(0, 0.036, -0.01);
      hair.scale.set(1, 1.06, 1.08);
      spare.add(face, hair);
      head.add(spare);
      void faces
        .make("/people/" + id, skin, tone, "mid")
        .then((loaded) => {
          if (!loaded) return;
          spare.visible = false;
          head.add(loaded);
          refresh();
        })
        .catch(() => {
          /* Keep the solid head if the optional face pack is offline. */
        });
      return { head, spine, base: spine.rotation.x, role: i, root, offset: k * 1.78 };
    }),
  );
  function update(frame: Frame) {
    const time = frame.tick * 0.2;
    for (const { head, spine, base, role, root, offset } of staff) {
      const glance = role === 2 && Math.cos(time * 0.93 + offset) > 0.27;
      const bearing = Math.atan2(
        frame.puck.x - root.position.x,
        Math.max(7, frame.puck.y - root.position.z),
      );
      const yaw = glance ? 0 : Math.max(-0.98, Math.min(0.98, bearing - root.rotation.y));
      const tilt = glance ? 0.57 : 0.065 + 0.04 * Math.sin(time * 1.31 + offset);
      head.rotation.set(tilt, yaw, 0, "YXZ");
      spine.rotation.x = base + 0.009 * Math.sin(time * 1.92 + offset) + (glance ? 0.06 : 0);
    }
  }
  return { group, update };
}
