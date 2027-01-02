import { Group, Vector3 } from "three";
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
import { skaterGloves } from "./athlete/skaterGlove";
import { legs, keeperPads } from "./athlete/skates";
import { runnerTracking } from "./runnerTracking";
import { skaterBladeYaw } from "./bladeContact";
import { portraitGrip } from "./athlete/portraitGrip";
import { shaft } from "./athlete/stick";
import { sweater } from "./athlete/weave";
import { black, smooth, white, type Suit } from "./athlete/shape";

const up = new Vector3(0, 1, 0);
const fittedHeads = new WeakSet<object>();
// Rocketbox busts extend well below the collar. Hide that part inside the neck
// so a head turn cannot pull a fragment of the chest through the sweater.
export function fitNeck(geometry: import("three").BufferGeometry) {
  if (fittedHeads.has(geometry)) return;
  fittedHeads.add(geometry);
  const { position: a, normal } = geometry.attributes;
  const direction = new Vector3(),
    throat = new Vector3();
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
    const lower = smooth((-y - 0.095) / 0.04);
    if (!lower) continue;
    const side = x * (1 - 0.57 * lower);
    const front = z * (1 - 0.66 * lower) - 0.023 * lower;
    a.setXYZ(n, side, Math.max(y, -0.157), front);
    // The scan still has the original chest normals. Turn them towards
    // the throat's elliptical surface where the two meshes meet.
    if (normal) {
      throat.set(side * 1.17, 0.003, front + 0.031).normalize();
      direction
        .fromBufferAttribute(normal, n)
        .lerp(throat, smooth((-y - 0.095) / 0.022))
        .normalize();
      normal.setXYZ(n, direction.x, direction.y, direction.z);
    }
  }
  a.needsUpdate = true;
  if (normal) normal.needsUpdate = true;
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
  hair(suit);
  legs(suit);
  uniform(suit);
  const pads = goalie ? keeperPads(suit) : undefined;
  if (pads) root.add(...pads.meshes);
  const bindCatcher = goalie ? gloves(suit) : undefined;
  const grips = !goalie && !official ? skaterGloves(suit) : undefined;
  const gloved = w.indexCount;
  if (official || !goalie) hands(suit);
  const body = w.dress(rig, sweater(suit));
  grips?.bind(body);
  const foldCatcher = bindCatcher?.(body);
  body.name = "Hockey uniform";
  const complete = body.geometry.index!;
  if (!official) body.geometry.setDrawRange(0, gloved);
  body.frustumCulled = true;
  root.add(body);
  body.computeBoundingSphere();
  if (body.boundingSphere) body.boundingSphere.radius += 1.8;
  const stick = shaft(p, goalie, portrait),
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
  // A portrait can be replaced before its shared scan finishes loading.
  // A retired rig must not receive a new material or invalidate the new pose.
  let retired = false;
  const retire = () => {
    retired = true;
  };
  root.addEventListener("removed", retire);
  void facesCache
    .make("/people/" + name, p.skin, tone, portrait ? "near" : "mid")
    .then((mesh) => {
      if (!mesh) return;
      if (retired && !root.parent) {
        mesh.material.dispose();
        return;
      }
      fitNeck(mesh.geometry);
      head.remove(fallback);
      fallback.material.dispose();
      mesh.name = name;
      if (portrait) mesh.castShadow = mesh.receiveShadow = true;
      head.add(mesh);
      refresh();
    })
    .catch(() => {
      /* Missing optional art keeps a locally shaded head. */
    })
    .finally(() => root.removeEventListener("removed", retire));
  const height = p.height / 72;
  root.scale.setScalar(height / 0.3048);
  const a = new Vector3(),
    b = new Vector3(),
    delta = new Vector3();
  const feet = [new Vector3(), new Vector3()];
  const footYaw = [0, 0];
  const track = !goalie && !official ? runnerTracking() : undefined;
  const pose = (params: Stride, dt = 0, snap = true) => {
    const fighting = params.fight !== undefined && !official && !goalie;
    const stride = skating(params);
    const poseResult =
      portrait && !goalie && !official ? portraitGrip(p.hand, stride.body) : stride;
    const { body: stance, crown, toe } = poseResult;
    track?.(
      stance,
      root,
      dt,
      snap || !!params.pose || !!params.seated || !!params.faceoff || params.fight !== undefined,
    );
    feet[0].fromArray(stance.footL);
    feet[1].fromArray(stance.footR);
    footYaw[0] = stance.footRotL[0];
    footYaw[1] = stance.footRotR[0];
    rig.apply(stance);
    foldCatcher?.(params.save?.close ?? 0);
    if (grips) {
      grips.pose(
        body,
        crown,
        toe,
        poseResult.grip,
        !!params.seated,
        fighting ? equipment : undefined,
      );
      body.geometry.setDrawRange(0, fighting ? complete.count : gloved);
    }
    pads?.align(stance, params.butterfly);
    if (official) return;
    a.fromArray(crown);
    b.fromArray(toe);
    // The high ready stance can raise the match stick. In the editor,
    // rest the actual curved sole on the ice while keeping the blocker fixed.
    if (portrait) b.y = stick.restHeight;
    stick.group.position.copy(a);
    stick.group.scale.y = delta.subVectors(b, a).length();
    delta.normalize();
    if (grips && !params.seated && !fighting) grips.alignHandle(stick.group, delta);
    else stick.group.quaternion.setFromUnitVectors(up, delta);
    stick.blade.position.copy(b);
    const yaw = skaterBladeYaw(p.hand);
    const turn = stride.grip.loose;
    stick.blade.rotation.y =
      portrait || goalie ? stick.portraitYaw : yaw + turn * (Math.atan2(delta.x, delta.z) - yaw);
    stick.poseGrip?.(delta);
    return "hit" in stride ? stride.hit : undefined;
  };
  return {
    root,
    pose,
    head,
    height,
    stick,
    equipment,
    feet,
    footYaw,
  };
}
