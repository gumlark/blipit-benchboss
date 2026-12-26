import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhongMaterial,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type ColorRepresentation,
  type BufferGeometry,
} from "three";
import {
  CharacterRig,
  Wardrobe,
  REST_SKELETON,
  artwork,
  type BoneName,
  type Faces,
  type Vec3,
} from "@blipit/sports-core/stage";
import type { Player, Team } from "@blipit/league";
import { badge, contrast } from "./mark";
import { skating, type Stride } from "./skate";

const faces = [
  ["sports-male-01", [0.738, 0.371, 0.227]],
  ["business-male-06", [0.571, 0.235, 0.141]],
  ["male-adult-12", [0.202, 0.08, 0.041]],
  ["sports-male-04", [0.672, 0.305, 0.191]],
  ["police-male-01", [0.366, 0.156, 0.06]],
  ["military-male-06", [0.11, 0.04, 0.02]],
  ["construction-male-08", [0.558, 0.254, 0.12]],
  ["business-male-02", [0.708, 0.376, 0.223]],
] as const;
const vec = (v: Vec3) => new Vector3(...v);
const Y = new Vector3(0, 1, 0);
const pos = (joint: BoneName) => vec(REST_SKELETON.bones[joint].position);
const navy = 0x101822,
  black = 0x10151c,
  white = 0xf5faff;
const marks = (team: Team, p: Player, cloth: string, official: boolean) =>
  artwork(512, 256, (c) => {
    c.fillStyle = "white";
    c.fillRect(0, 0, 512, 256);
    c.fillStyle = cloth;
    c.fillRect(0, 0, 512, 230);
    if (official) {
      c.fillStyle = "white";
      for (let i = 0; i < 512; i += 26) c.fillRect(i, 0, 12, 230);
      return;
    }
    const ink = contrast(cloth);
    badge(c, team, 128, 110, 178);
    c.textAlign = "center";
    c.fillStyle = ink;
    c.font = "900 30px sans-serif";
    c.fillText(team.abbr, 128, 222);
    c.font = "900 31px sans-serif";
    c.fillText(p.name.trim().split(/\s+/).at(-1)!.toUpperCase(), 384, 57, 211);
    c.font = "900 182px sans-serif";
    c.strokeStyle = team.secondary;
    c.lineWidth = 6;
    c.strokeText(p.number.toString(), 384, 207, 216);
    c.fillText(p.number.toString(), 384, 207, 216);
  });
/** Uniform plates, sleeves, pads, trim, gloves, skates and helmet share a single skinned mesh. */
function gear(
  team: Team,
  p: Player,
  away: boolean,
  rig: CharacterRig,
  official: boolean,
  line: boolean,
) {
  const w = new Wardrobe();
  const goalie = !official && p.position === "G";
  const cloth = official ? "#13181d" : away ? team.away : team.home;
  const helmet = official ? navy : away ? white : team.primary;
  const trim = official ? (line ? white : "#ff802b") : away ? team.primary : team.secondary;
  const accent = official ? white : contrast(cloth);
  const build = (p.build - 3) * 0.036 + (goalie ? 0.09 : 0);
  const ball = (bone: BoneName, c: ColorRepresentation, at: Vec3, size: Vec3) => {
    w.add(new SphereGeometry(1, 10, 8).scale(...size).translate(...at), bone, c);
  };
  const plate = (bone: BoneName, c: ColorRepresentation, at: Vec3, size: Vec3) => {
    w.add(new BoxGeometry(...size).translate(...at), bone, c);
  };
  const tube = (
    bone: BoneName,
    c: ColorRepresentation,
    a: Vector3,
    b: Vector3,
    r1: number,
    r2 = r1,
  ) => {
    const line = b.clone().sub(a),
      m = a.clone().lerp(b, 0.5);
    w.add(
      new CylinderGeometry(r2, r1, line.length(), 10)
        .applyQuaternion(new Quaternion().setFromUnitVectors(Y, line.normalize()))
        .translate(m.x, m.y, m.z),
      bone,
      c,
    );
  };
  const outerwear: (() => void)[] = [];
  const thick = 1 + build;
  const torso = (
    base: number,
    end: number,
    bottom: number,
    top: number,
    c: ColorRepresentation,
    design = false,
  ) => {
    const shape = new CylinderGeometry(top * thick, bottom * thick, end - base, 24, 6, true)
      .scale(1, 1, 0.7)
      .translate(0, (base + end) / 2, 0.013);
    w.add(shape, "spine_03", c, {
      uv: design
        ? (x, y, z) => [
            z > 0.013 ? 0.25 + x / (1.15 * thick) : 0.75 - x / (1.15 * thick),
            0.13 + (0.86 * (y - base)) / (end - base),
          ]
        : undefined,
      pair: "pelvis",
      weight: (_x, y) => Math.max(0, Math.min(1, (1.235 - y) / 0.26)),
    });
  };
  torso(0.969, 1.492, 0.246, 0.258, 0xffffff, true);
  ball("spine_03", cloth, [0, 1.466, 0.01], [0.254 * thick, 0.072, 0.177 * thick]);
  torso(0.916, 0.969, 0.242, 0.246, team.stripes === "Plain" ? cloth : trim);
  if (!official && team.stripes === "Double") torso(0.89, 0.916, 0.24, 0.242, accent);
  ball("pelvis", navy, [0, 0.936, -0.015], [0.219 * thick, 0.141, 0.136]);
  ball("spine_03", navy, [0, 1.508, 0.013], [0.138, 0.045, 0.114]);
  ball("neck_01", p.skin, [0, 1.596, 0.037], [0.077, 0.119, 0.089]);
  tube("neck_01", trim, new Vector3(0, 1.516, 0.012), new Vector3(0, 1.561, 0.017), 0.124, 0.097);
  const [hx, hy, hz] = REST_SKELETON.bones.head.position;
  // Slots in the shell, ear protection, chin straps and side trim.
  const shell = new SphereGeometry(1, 20, 13, 0, 2 * Math.PI, 0, Math.PI * 0.52)
    .scale(0.123, 0.134, 0.143)
    .translate(hx, hy + 0.054, hz - 0.005);
  w.add(shell, "head", helmet);
  ball("head", helmet, [hx, hy + 0.027, hz - 0.075], [0.124, 0.097, 0.073]);
  ball("head", p.hair, [hx, hy - 0.019, hz - 0.089], [0.098, 0.09, 0.064]);
  for (const k of [1, -1]) {
    const side = k === 1 ? "l" : "r";
    plate("head", helmet, [k * 0.105, hy + 0.012, hz - 0.018], [0.025, 0.104, 0.135]);
    plate("head", trim, [k * 0.119, hy + 0.048, hz - 0.016], [0.006, 0.015, 0.105]);
    ball("head", navy, [k * 0.12, hy + 0.006, hz - 0.025], [0.005, 0.018, 0.015]);
    tube(
      "head",
      navy,
      new Vector3(k * 0.11, hy, hz),
      new Vector3(k * 0.056, hy - 0.123, hz + 0.051),
      0.009,
    );
    plate("head", navy, [k * 0.042, hy + 0.156, hz + 0.049], [0.015, 0.016, 0.046]);
    const upper = ("upperarm_" + side) as BoneName,
      lower = ("lowerarm_" + side) as BoneName,
      wrist = ("hand_" + side) as BoneName;
    const shoulder = pos(upper),
      elbow = pos(lower),
      hand = pos(wrist);
    const span = (
      bone: BoneName,
      c: ColorRepresentation,
      from: number,
      to: number,
      wide: number,
      end = wide,
    ) => {
      const a = bone === upper ? shoulder : elbow,
        b = bone === upper ? elbow : hand;
      tube(bone, c, a.clone().lerp(b, from), a.clone().lerp(b, to), wide * thick, end * thick);
    };
    ball(upper, cloth, [k * 0.21, 1.455, 0.018], [0.113 * thick, 0.105, 0.122 * thick]);
    span(upper, cloth, 0, 0.73, 0.118, 0.098);
    span(upper, official || team.stripes !== "Plain" ? trim : cloth, 0.73, 1, 0.098, 0.092);
    if (!official && team.stripes === "Double") span(upper, accent, 0.55, 0.66, 0.104, 0.101);
    ball(lower, cloth, [elbow.x, elbow.y, elbow.z], [0.096 * thick, 0.092 * thick, 0.098 * thick]);
    span(lower, cloth, 0, 0.82, 0.093, 0.081);
    span(lower, official ? white : navy, 0.7, 0.96, 0.102, 0.093);
    span(lower, trim, 0.75, 0.82, 0.104);
    if (!official && !goalie) {
      ball(wrist, p.skin, [hand.x, hand.y, hand.z], [0.057, 0.052, 0.061]);
      ball(wrist, p.skin, [hand.x - 0.035 * k, hand.y, hand.z + 0.031], [0.029, 0.028, 0.024]);
    }
    outerwear.push(() => {
      const glove = goalie ? 0.133 : official ? 0.054 : 0.091;
      ball(
        wrist,
        goalie ? white : official ? p.skin : navy,
        [hand.x, hand.y, hand.z],
        [glove, glove, glove * 1.18],
      );
      if (!official) {
        for (let n = 0; n < 3; n++)
          plate(
            wrist,
            goalie ? trim : team.primary,
            [hand.x + k * glove * 0.73, hand.y + 0.046 - n * 0.036, hand.z + 0.023],
            [glove * 0.55, 0.028, glove * 1.43],
          );
      }
    });
    const thigh = ("thigh_" + side) as BoneName,
      calf = ("calf_" + side) as BoneName,
      foot = ("foot_" + side) as BoneName;
    const hips = pos(thigh),
      knee = pos(calf),
      ankle = pos(foot);
    const hem = hips.clone().lerp(knee, 0.84);
    tube(thigh, navy, hips, hem, 0.116 * thick, 0.129 * thick);
    tube(
      thigh,
      official ? navy : team.primary,
      hips.clone().lerp(knee, 0.74),
      hips.clone().lerp(knee, 0.8),
      0.131 * thick,
    );
    ball(calf, official ? navy : cloth, [knee.x, knee.y, knee.z], [0.107, 0.125, 0.109]);
    tube(calf, official ? navy : cloth, knee, ankle, 0.102, 0.067);
    if (!official && team.stripes !== "Plain") {
      tube(
        calf,
        trim,
        knee.clone().lerp(ankle, 0.31),
        knee.clone().lerp(ankle, 0.45),
        0.095,
        0.088,
      );
      if (team.stripes === "Double")
        tube(
          calf,
          accent,
          knee.clone().lerp(ankle, 0.49),
          knee.clone().lerp(ankle, 0.55),
          0.088,
          0.086,
        );
    }
    if (goalie) {
      plate(calf, white, [k * 0.177, 0.365, 0.111], [0.265, 0.57, 0.117]);
      plate(calf, team.primary, [k * 0.283, 0.365, 0.174], [0.027, 0.555, 0.016]);
      for (let n = 0; n < 4; n++)
        plate(
          calf,
          n === 3 ? trim : 0xb1bfd1,
          [k * 0.166, 0.159 + n * 0.116, 0.174],
          [0.198, 0.011, 0.011],
        );
    }
    plate(foot, navy, [ankle.x, 0.093, 0.04], [0.147, 0.193, 0.234]);
    ball(foot, black, [ankle.x, 0.061, 0.124], [0.087, 0.076, 0.121]);
    for (let n = 0; n < 4; n++)
      plate(foot, white, [ankle.x, 0.112 + n * 0.013, 0.193 - 0.014 * n], [0.088, 0.007, 0.013]);
    plate(foot, white, [ankle.x, -0.019, 0.066], [0.071, 0.055, 0.294]);
    plate(foot, 0x647788, [ankle.x, -0.057, 0.066], [0.015, 0.022, 0.318]);
  }
  if (goalie) {
    for (let j = -2; j <= 2; j++) {
      const a = new Vector3(j * 0.043, hy + 0.051, hz + 0.134 - Math.abs(j) * 0.006);
      tube("head", white, a, new Vector3(j * 0.035, hy - 0.124, hz + 0.118), 0.004);
    }
    for (let j = 0; j < 5; j++)
      plate(
        "head",
        0x869baf,
        [0, hy + 0.041 - j * 0.042, hz + 0.139 - j * 0.004],
        [0.195, 0.006, 0.006],
      );
    plate("head", white, [0, hy - 0.113, hz + 0.095], [0.157, 0.067, 0.061]);
  }
  const bareHands = w.indexCount;
  for (const draw of outerwear) draw();
  return { body: w.dress(rig, marks(team, p, cloth, official)), bareHands };
}

const shaft = (goalie: boolean, tape: string) => {
  const group = new Group();
  const add = (geometry: BufferGeometry, color: ColorRepresentation, y: number, z = 0) => {
    const part = new Mesh(geometry, new MeshPhongMaterial({ color }));
    part.position.set(0, y, z);
    group.add(part);
  };
  add(new BoxGeometry(0.03, 1.09, 0.035), black, 0.485);
  add(new BoxGeometry(0.035, 0.12, 0.04), tape, 0.016);
  add(new BoxGeometry(0.033, 0.04, 0.04), 0xf26750, 0.4);
  if (goalie) add(new BoxGeometry(0.075, 0.67, 0.06), 0xfcf9ef, 0.68);
  const blade = new Mesh(
    new BoxGeometry(0.027, 0.066, 0.295),
    new MeshPhongMaterial({ color: tape }),
  );
  return { group, blade };
};
export function athlete(
  team: Team,
  p: Player,
  away: boolean,
  facesCache: Faces,
  refresh: () => void,
  official = false,
  portrait = false,
  line = false,
) {
  const goalie = p.position === "G" && !official;
  const rig = new CharacterRig(),
    root = new Group();
  const { body, bareHands } = gear(team, p, away, rig, official, line);
  body.frustumCulled = true;
  root.add(body);
  body.computeBoundingSphere();
  if (body.boundingSphere) body.boundingSphere.radius += 1.8;
  const stick = shaft(goalie, p.tape);
  const equipment = new Group();
  equipment.add(stick.group, stick.blade);
  root.add(equipment);
  stick.group.visible = stick.blade.visible = !official;
  const head = rig.bone("head");
  const fallback = new Mesh(
    new SphereGeometry(0.106, 12, 10),
    new MeshPhongMaterial({ color: p.skin }),
  );
  fallback.scale.set(0.95, 1.22, 1.11);
  head.add(fallback);
  if (!goalie && !official && p.visor) {
    const shield = new Mesh(
      new PlaneGeometry(0.197, 0.084),
      new MeshBasicMaterial({
        color: 0x9ae5ff,
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
      }),
    );
    shield.position.set(0, 0.018, 0.149);
    head.add(shield);
  }
  const [name, tone] = faces[p.face] ?? faces[0];
  void facesCache
    .make("/people/" + name, p.skin, tone, portrait ? "near" : "mid")
    .then((mesh) => {
      if (!mesh) return;
      fallback.visible = false;
      head.add(mesh);
      refresh();
    })
    .catch(() => {
      /* Missing optional art leaves the local head in place. */
    });
  const height = p.height / 72;
  root.scale.setScalar(height / 0.3048);
  let dropped: Group | undefined;
  const pose = (params: Stride) => {
    const fighting = params.fight !== undefined;
    if (fighting && !dropped) {
      dropped = new Group();
      const cuff = new MeshPhongMaterial({ color: team.primary });
      const shell = new MeshPhongMaterial({ color: navy });
      for (const k of [-1, 1]) {
        const glove = new Group();
        glove.add(new Mesh(new SphereGeometry(1, 9, 6).scale(0.089, 0.077, 0.121), shell));
        const trim = new Mesh(new BoxGeometry(0.166, 0.094, 0.068), cuff);
        trim.position.set(0, 0.018, -0.084);
        glove.add(trim);
        for (let n = 0; n < 3; n++) {
          const band = new Mesh(new BoxGeometry(0.038, 0.029, 0.111), cuff);
          band.position.set(0.047 * (n - 1), 0.058, 0.022);
          glove.add(band);
        }
        glove.position.set(0.47 * k, 0.092, k === 1 ? -0.31 : -0.84);
        glove.rotation.y = k * 0.58;
        dropped.add(glove);
      }
      equipment.add(dropped);
    }
    if (dropped) {
      dropped.visible = fighting;
      body.geometry.setDrawRange(0, fighting ? bareHands : Infinity);
    }
    const { body: stance, crown, toe } = skating(params);
    rig.apply(stance);
    const a = vec(crown),
      b = vec(toe);
    stick.group.position.copy(a);
    stick.group.scale.y = a.distanceTo(b);
    stick.group.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
    const side = p.hand === "L" ? 1 : -1;
    stick.blade.position.copy(b).add(new Vector3(-side * 0.118, 0, 0.072));
    stick.blade.rotation.y = -1.025 * side;
  };
  return { root, pose, head, height, stick, equipment };
}
