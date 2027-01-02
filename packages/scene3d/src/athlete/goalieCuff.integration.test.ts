import { expect, it } from "vitest";
import { Box3, Mesh, Quaternion, Ray, Triangle, Vector3 } from "three";
import { BONES, CharacterRig, REST_HANDS, Wardrobe } from "@blipit/sports-core/stage";
import { makeLeague } from "@blipit/league";
import { skating } from "../skate";
import { uniform } from "./cloth";
import { shaft } from "./stick";
import type { Read } from "./goalie";
import { gloves } from "./gloves";
import { smooth, vec, type Suit } from "./shape";

const [team] = makeLeague("keeper-cuff");
// Lateral reach and height in metres, butterfly and cover progress.
const catches = [
  ["high", 1.025, 1.31, 0.29, 0],
  ["low", 0.895, 0.32, 1, 0],
  ["inside", 0.152, 0.64, 0.95, 0],
  ["extended", 0.82, 0.94, 0.55, 0],
  ["fold", 0.72, 1.14, 0.74, 0.55],
  ["cover", 0.72, 1.14, 1, 1],
] as const;

const blockerPositions = [
  ...catches,
  // Cross the low/high transition and the edge of the chest-save zone.
  ...[0.31, 0.39, 0.5, 0.65, 0.85, 1, 1.13, 1.2, 1.27, 1.31].flatMap((y) =>
    [0.001, 0.08, 0.145, 0.23, 0.36, 0.43, 0.51, 0.59, 0.66, 0.75, 0.9, 1.025]
      .filter((x) => x > 0.14 || y <= 0.51)
      .map((x) => [`${x}-${y}`, x, y, 1 - 0.71 * smooth((y - 0.9) / 0.32), 0] as const),
  ),
  ["inside high", 0.33, 1.2, 0.4, 0],
  ["inside low", 0.16, 0.31, 1, 0],
  ["low across", 0.02, 0.45, 1, 0],
  ["ready", 0.36, 0.74, 0, 0],
  ["on stick", 0.01, 0.08, 1, 0],
  ["other hand", -0.77, 1.24, 0.29, 0],
] as const;

function triangles(mesh: Mesh) {
  const { position } = mesh.geometry.attributes;
  const points = Array.from({ length: position.count }, (_, i) =>
    new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld),
  );
  const idx = mesh.geometry.index!.array;
  const faces: Triangle[] = [];
  for (let i = 0; i < idx.length; i += 3)
    faces.push(new Triangle(points[idx[i]], points[idx[i + 1]], points[idx[i + 2]]));
  return faces;
}

// Group adjacent faces for the current pose only. Rebuild after every skin transform.
// A ray or triangle missing the whole padded group cannot hit any member.
function groups(faces: Triangle[]) {
  const result = [];
  for (let i = 0; i < faces.length; i += 32) {
    const chunk = faces.slice(i, i + 32);
    const bounds = new Box3();
    for (const { a, b, c } of chunk) bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    result.push({ bounds: bounds.expandByScalar(1e-9), chunk, offset: i });
  }
  return result;
}

// Test edges in both directions. A ray down the shaft alone misses the
// paddle's wide edges where they pass the bottom of the blocking board.
function intersects(a: Triangle[], b: Triangle[]) {
  const ray = new Ray(),
    hit = new Vector3(),
    bounds = new Box3();
  const batches = groups(b);
  const boxes = b.map((t) => new Box3().setFromPoints([t.a, t.b, t.c]));
  function cuts(t: Triangle, other: Triangle) {
    for (const [p, q] of [
      [t.a, t.b],
      [t.b, t.c],
      [t.c, t.a],
    ]) {
      const len = ray.direction.subVectors(q, p).length();
      ray.direction.normalize();
      ray.origin.copy(p);
      if (ray.intersectTriangle(other.a, other.b, other.c, false, hit) && hit.distanceTo(p) <= len)
        return true;
    }
    return false;
  }
  for (const t of a) {
    bounds.setFromPoints([t.a, t.b, t.c]);
    for (const batch of batches) {
      if (!bounds.intersectsBox(batch.bounds)) continue;
      for (let i = batch.offset; i < batch.offset + batch.chunk.length; i++) {
        if (bounds.intersectsBox(boxes[i]) && (cuts(t, b[i]) || cuts(b[i], t))) return true;
      }
    }
  }
  return false;
}

function checkGrip(
  name: string,
  stick: ReturnType<typeof shaft>,
  end: Vector3,
  heel: Vector3,
  guard: Triangle[],
  cloth: Triangle[],
) {
  const { group, poseGrip } = stick;
  const axis = heel.clone().sub(end);
  group.position.copy(end);
  group.scale.y = axis.length();
  poseGrip!(axis.normalize());
  group.updateMatrixWorld(true);
  const handle = triangles(group);
  const curled = triangles(group.getObjectByName("Blocker grip") as Mesh);
  expect(intersects(handle, guard), name + " clips blocker").toBe(false);
  expect(intersects(handle, cloth), name + " clips sleeve").toBe(false);
  expect(intersects(curled, guard), name + " detached fingers").toBe(true);
  expect(intersects(curled, handle), name + " clips fingers").toBe(false);
  const fingers = groups(curled),
    grip = groups(handle);
  const x = new Vector3(1, 0, 0).applyQuaternion(group.quaternion);
  // The index extends along the face of the paddle. Check contact there
  // and around each of the remaining three fingers on the handle.
  const brace = new Ray(
    end.clone().addScaledVector(axis, 0.064),
    new Vector3(0, 0, -1).applyQuaternion(group.quaternion),
  );
  const indexGap = surfaces(brace, fingers).inner - surfaces(brace, grip).outer;
  expect(indexGap, name + " index").toBeGreaterThanOrEqual(0);
  expect(indexGap, name + " index").toBeLessThan(0.001);
  for (let j = 1; j < 4; j++) {
    const center = end.clone().addScaledVector(axis, -0.012 - 0.024 * j);
    for (let i = 0; i < 8; i++) {
      const ray = new Ray(center, x.clone().applyAxisAngle(axis, (i * Math.PI) / 4));
      const gap = surfaces(ray, fingers).inner - surfaces(ray, grip).outer;
      expect(gap, name + " finger " + j).toBeGreaterThanOrEqual(0);
      expect(gap, name + " finger " + j).toBeLessThan(0.001);
    }
  }
}

function surfaces(ray: Ray, batches: ReturnType<typeof groups>) {
  const p = new Vector3();
  let inner = Infinity,
    outer = -Infinity;
  for (const batch of batches) {
    if (!ray.intersectsBox(batch.bounds)) continue;
    for (const { a, b, c } of batch.chunk) {
      if (!ray.intersectTriangle(a, b, c, false, p)) continue;
      const distance = ray.origin.distanceTo(p);
      inner = Math.min(inner, distance);
      outer = Math.max(outer, distance);
    }
  }
  return { inner, outer };
}

function checkOpening(
  name: string,
  wrist: Vector3,
  axis: Vector3,
  glove: ReturnType<typeof groups>,
  cloth: ReturnType<typeof groups>,
) {
  const right = (Math.abs(axis.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0))
    .cross(axis)
    .normalize();
  const fromElbow = axis.clone().negate();
  const entrance = wrist.clone().addScaledVector(axis, 0.15);
  expect(
    surfaces(new Ray(entrance, fromElbow), glove).inner,
    name + " capped cuff",
  ).toBeGreaterThan(0.15);
  for (let n = 0; n < 24; n++) {
    const radial = right.clone().applyAxisAngle(axis, (n * Math.PI) / 12);
    // Probe the wrist and lip along the arm. A cap on any layer blocks entry.
    const atLip = entrance.clone().addScaledVector(radial, 0.025);
    const stop = surfaces(new Ray(atLip, fromElbow), glove);
    expect(stop.inner, name + " blocked cuff").toBeGreaterThan(0.15);

    // Sample full radial sections through the sleeve, lining and outer shell.
    for (const depth of [0.015, 0.035, 0.05, 0.07, 0.09]) {
      const ray = new Ray(wrist.clone().addScaledVector(axis, depth), radial);
      const { inner, outer } = surfaces(ray, glove);
      const shirt = surfaces(ray, cloth).outer;
      const label = `${name} at ${depth * 1000} mm, ${n * 15}°`;
      expect(shirt, label).toBeGreaterThan(0.025);
      expect(shirt, label).toBeLessThan(inner);
      expect(inner, label).toBeGreaterThanOrEqual(depth >= 0.05 ? 0.05 : 0.03);
      expect(outer - inner, label).toBeGreaterThan(0.002);
    }
  }
}

for (const hand of ["L", "R"] as const)
  for (const near of [false, true])
    for (const piece of ["glove", "blocker"] as const) {
      it(`keeps a clear ${piece} cuff for ${hand}-catch goalies at ${near ? "near" : "rink"} detail`, () => {
        const rig = new CharacterRig(),
          w = new Wardrobe();
        const suit: Suit = {
          w,
          team,
          p: { ...team.players[18], hand },
          near,
          base: team.home,
          trim: team.secondary,
          accent: "#ffffff",
          trousers: "#142038",
          goalie: true,
          official: false,
          line: false,
          build: near ? 0.84 : -0.84,
          muscle: near ? 0.9 : 0,
        };
        uniform(suit);
        const gloveStart = w.indexCount;
        gloves(suit);
        const body = w.dress(rig);
        const { position, skinIndex, skinWeight } = body.geometry.attributes,
          index = body.geometry.index!.array;
        const stick = piece === "blocker" ? shaft(suit.p, true) : undefined;
        const side = (hand === "L") === (piece === "glove") ? "l" : "r";
        const wristBone = rig.bone(`hand_${side}`),
          elbowBone = rig.bone(`lowerarm_${side}`);
        const arm = BONES.indexOf(`lowerarm_${side}`),
          palm = BONES.indexOf(`hand_${side}`);
        // Use the real skin weights to isolate the selected arm and its equipment,
        // and exclude the upper sleeve that can fold back across it during a cover.
        const points = new Map<number, Vector3>();
        const glove: Triangle[] = [],
          cloth: Triangle[] = [];
        function point(i: number) {
          if (!points.has(i)) points.set(i, new Vector3());
          return points.get(i)!;
        }
        for (let i = 0; i < index.length; i += 3) {
          const equipment = i >= gloveStart;
          const bound = [0, 1, 2, 3].some((k) => {
            const bone = skinIndex.getComponent(index[i], k);
            return equipment
              ? bone === arm || bone === palm
              : bone === arm && skinWeight.getComponent(index[i], k) > 0.999;
          });
          if (bound)
            (equipment ? glove : cloth).push(
              new Triangle(point(index[i]), point(index[i + 1]), point(index[i + 2])),
            );
        }
        const glovePoints = new Set(glove.flatMap(({ a, b, c }) => [a, b, c]));
        for (const [name, across, y, drop, cover] of piece === "glove"
          ? catches
          : blockerPositions) {
          const save: Read = {
            piece: name === "on stick" ? "stick" : name === "other hand" ? "glove" : piece,
            x: across * (side === "l" ? 1 : -1),
            y,
            front: 0,
            drive: name === "ready" ? 0 : 1,
            drop,
            contact: 1,
            cover,
          };
          const pose = skating({
            t: 0,
            pace: 0,
            yaw: 0,
            edge: 0,
            aim: 0,
            swing: 0,
            goalie: true,
            official: false,
            check: 0,
            butterfly: drop,
            hand,
            save,
          });
          if (!("hit" in pose)) throw Error("Missing save contact");
          rig.apply(pose.body);
          body.updateMatrixWorld(true);
          for (const [i, p] of points)
            body.applyBoneTransform(i, p.fromBufferAttribute(position, i));
          const wrist = wristBone.getWorldPosition(new Vector3()),
            axis = elbowBone.getWorldPosition(new Vector3()).sub(wrist).normalize();
          const equipment = groups(glove);
          checkOpening(name, wrist, axis, equipment, groups(cloth));

          const rotation = wristBone.getWorldQuaternion(new Quaternion());
          const fingers = vec(REST_HANDS[side].direction).applyQuaternion(rotation).normalize();
          const cross = vec(REST_HANDS[side].palm)
            .applyQuaternion(rotation)
            .cross(fingers)
            .normalize();
          const facing = fingers.clone().cross(cross),
            hit = vec(pose.hit);
          if (stick) {
            checkGrip(name, stick, vec(pose.crown), vec(pose.toe), glove, cloth);
            if (save.piece === "blocker" && !cover) {
              const contact = surfaces(new Ray(hit, facing), equipment).inner;
              expect(contact, name).toBeGreaterThan(0.025);
              expect(contact, name).toBeLessThan(0.039);
            }
            continue;
          }
          // Verify both wings stand forward of the web. Even on an inside
          // sweep the opening must stay within 45° of the incoming shot.
          if (cover === 0) expect(facing.z, name).toBeGreaterThan(Math.SQRT1_2);
          if (cover === 1) expect(facing.y, name).toBeLessThan(-0.9);
          const pocket = wrist
            .clone()
            .addScaledVector(fingers, 0.18)
            .addScaledVector(facing, 0.055);
          expect(pocket.distanceTo(hit), name).toBeLessThan(0.001);
          let left = false,
            right = false,
            web = false;
          for (const a of glovePoints) {
            const p = a.clone().sub(hit);
            if (Math.abs(p.dot(fingers)) > 0.036) continue;
            const x = p.dot(cross),
              z = p.dot(facing);
            if (x < -0.09 && z > 0.025) left = true;
            if (x > 0.09 && z > 0.025) right = true;
            if (Math.abs(x) < 0.022 && z < -0.027) web = true;
          }
          expect({ left, right, web }, name).toEqual({ left: true, right: true, web: true });
        }
        if (stick) {
          stick.group.traverse((o) => {
            if (o instanceof Mesh) {
              o.geometry.dispose();
              o.material.dispose();
            }
          });
          stick.blade.geometry.dispose();
          stick.blade.material.dispose();
        }
        body.geometry.dispose();
        body.material.dispose();
      }, 15_000);
    }
