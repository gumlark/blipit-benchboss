import { Group, Mesh, MeshPhongMaterial, Vector3, Uint16BufferAttribute } from "three";
import { CharacterRig, Wardrobe, type Faces } from "@blipit/sports-core/stage";
import type { Player, Team } from "@blipit/league";
import { contrast } from "./mark";
import { skating, type Stride } from "./skate";
import { faces } from "./athlete/faces";
import { hair } from "./athlete/hair";
import { reserveHead } from "./athlete/reserve";
import { helmet } from "./athlete/helmet";
import { uniform, hands } from "./athlete/cloth";
import { gloves } from "./athlete/gloves";
import { legs, keeperPads } from "./athlete/skates";
import { shaft } from "./athlete/stick";
import { sweater } from "./athlete/weave";
import { black, navy, white, loft, tint, type Suit } from "./athlete/shape";

const up = new Vector3(0, 1, 0);
const fittedHeads = new WeakSet<object>();
// Rocketbox busts extend well below the collar. Hide that part inside the neck
// so a head turn cannot pull a fragment of the chest through the sweater.
export function fitNeck(geometry: import("three").BufferGeometry) {
  if (fittedHeads.has(geometry)) return;
  fittedHeads.add(geometry);
  const a = geometry.attributes.position;
  for (let n = 0; n < a.count; n++) {
    const y = a.getY(n);
    // Tuck the original scan's hair inside the padded shell at every
    // elevation. Long scanned locks can otherwise protrude above the vents.
    const x = a.getX(n),
      z = a.getZ(n);
    if (y >= 0.044 || (z < -0.042 && y >= -0.095)) {
      const h = Math.min(y, 0.156);
      const t = Math.max(0, (h - 0.043) / 0.119);
      const radius = Math.sqrt(1 - t * t);
      const sx = 0.101 * radius,
        sz = 0.123 * radius;
      const ratio = Math.max(1, Math.hypot(x / sx, (z + 0.004) / sz));
      a.setXYZ(n, x / ratio, h, (z + 0.004) / ratio - 0.004);
      continue;
    }
    const lower = Math.min(1, Math.max(0, (-y - 0.095) / 0.058));
    if (lower > 0)
      a.setXYZ(
        n,
        a.getX(n) * (1 - 0.57 * lower),
        Math.max(y, -0.157),
        a.getZ(n) * (1 - 0.66 * lower) - 0.023 * lower,
      );
  }
  a.needsUpdate = true;
}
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
    root = new Group(),
    w = new Wardrobe();
  const base = official ? black : away ? team.away : team.home;
  const trim = official ? (line ? white : "#fa7422") : away ? team.primary : team.secondary;
  const suit: Suit = {
    w,
    team,
    p,
    base,
    trim,
    accent: contrast(base),
    trousers: official ? "#161921" : "#142038",
    official,
    line,
    goalie,
    near: portrait,
    build: (p.build - 3) * 0.42,
    muscle: ((p.muscle ?? 3) - 2) * 0.3,
  };
  uniform(suit);
  hair(suit);
  legs(suit);
  const pads = goalie ? keeperPads(suit) : undefined;
  if (pads) root.add(...pads.meshes);
  const wrists = w.indexCount;
  if (!official) gloves(suit);
  const gloved = w.indexCount;
  if (official || !goalie) hands(suit);
  const body = w.dress(rig, sweater(suit));
  body.name = "Hockey uniform";
  const complete = body.geometry.index!;
  if (!official) body.geometry.setDrawRange(0, gloved);
  body.frustumCulled = true;
  root.add(body);
  body.computeBoundingSphere();
  if (body.boundingSphere) body.boundingSphere.radius += 1.8;
  const stick = shaft(p, goalie),
    equipment = new Group();
  equipment.add(stick.group, stick.blade);
  root.add(equipment);
  stick.group.visible = stick.blade.visible = !official;
  const head = rig.bone("head");
  const fallback = reserveHead(p.skin);
  fitNeck(fallback.geometry);
  head.add(fallback);
  helmet(
    head,
    p,
    official ? black : (p.helmet ?? (away ? white : team.primary)),
    trim,
    goalie,
    official,
    portrait,
  );
  const [name, tone] = faces[p.face] ?? faces[0];
  void facesCache
    .make("/people/" + name, p.skin, tone, portrait ? "near" : "mid")
    .then((mesh) => {
      if (!mesh) return;
      fitNeck(mesh.geometry);
      head.remove(fallback);
      fallback.material.dispose();
      mesh.name = name;
      head.add(mesh);
      refresh();
    })
    .catch(() => {
      /* Missing optional art keeps a locally shaded head. */
    });
  const height = p.height / 72;
  root.scale.setScalar(height / 0.3048);
  let dropped: Group | undefined;
  let ungloved: Uint16BufferAttribute | undefined;
  const a = new Vector3(),
    b = new Vector3(),
    delta = new Vector3();
  const feet = [new Vector3(), new Vector3()];
  const pose = (params: Stride) => {
    const fighting = params.fight !== undefined && !official && !goalie;
    if (fighting && !dropped) {
      dropped = new Group();
      ungloved = new Uint16BufferAttribute(
        [...complete.array.slice(0, wrists), ...complete.array.slice(gloved)],
        1,
      );
      for (const k of [-1, 1]) {
        const gear = loft(
          [
            [0, 0.087, 0.072],
            [0.029, 0.085, 0.072],
            [0.034, 0.07, 0.067],
            [0.064, 0.067, 0.062],
            [0.069, 0.071, 0.072],
            [0.131, 0.081, 0.075],
            [0.181, 0.073, 0.059],
            [0.208, 0.048, 0.034],
          ],
          10,
          0.63,
        );
        tint(gear, (i) => (i >= 30 && i < 40 ? team.primary : (p.gloves ?? navy)));
        const glove = new Mesh(gear, new MeshPhongMaterial({ vertexColors: true }));
        glove.position.set(0.47 * k, 0.089, k === 1 ? -0.31 : -0.84);
        glove.rotation.set(Math.PI / 2, k * 0.58, 0);
        dropped.add(glove);
      }
      equipment.add(dropped);
    }
    if (dropped && ungloved) {
      dropped.visible = fighting;
      const index = fighting ? ungloved : complete;
      if (body.geometry.index !== index) body.geometry.setIndex(index);
      body.geometry.setDrawRange(0, fighting ? ungloved.count : gloved);
    }
    const poseResult = skating(params);
    const { body: stance, crown, toe } = poseResult;
    feet[0].fromArray(stance.footL);
    feet[1].fromArray(stance.footR);
    rig.apply(stance);
    pads?.align(stance, params.butterfly);
    if (official) return;
    a.fromArray(crown);
    b.fromArray(toe);
    stick.group.position.copy(a);
    stick.group.scale.y = delta.subVectors(b, a).length();
    stick.group.quaternion.setFromUnitVectors(up, delta.normalize());
    stick.blade.position.copy(b);
    stick.blade.rotation.y = (p.hand === "L" ? -1 : 1) * (goalie ? -1.406 : 1.025);
    return "hit" in poseResult ? poseResult.hit : undefined;
  };
  return { root, pose, head, height, stick, equipment, feet };
}
