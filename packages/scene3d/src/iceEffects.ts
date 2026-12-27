import {
  InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Vector3,
  type Scene,
} from "three";
import type { Actor, Frame } from "@blipit/engine";

// Feet, seconds. Only a sharp loss of momentum loads a blade enough to
// throw a fan of snow. Ignore teleports, substitutions and faceoffs.
export function brake(a: Actor, b: Actor, dt: number) {
  if (a.i !== b.i || dt <= 0 || dt > 0.45 || Math.hypot(a.x - b.x, a.y - b.y) > 9) return;
  const v = Math.hypot(a.vx, a.vy);
  if (v < 12) return;
  const loss = v - (a.vx * b.vx + a.vy * b.vy) / v;
  if (loss / dt < 24) return;
  return { x: b.x, z: b.y, dx: a.vx / v, dz: a.vy / v, force: Math.min(loss / 12, 1), id: a.i };
}
type Stop = NonNullable<ReturnType<typeof brake>> & { tick: number };
export function iceEffects(scene: Scene, shadow: MeshBasicMaterial) {
  const shades = new InstancedMesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadow, 90);
  const snow = new InstancedMesh(
    new OctahedronGeometry(1),
    new MeshBasicMaterial({ color: 0xfafcff, transparent: true, opacity: 0.76, depthWrite: false }),
    256,
  );
  for (const m of [shades, snow]) {
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
  }
  const item = new Object3D(),
    point = new Vector3();
  let stops: Stop[] = [];
  function shade(x: number, z: number, angle: number, w: number, l: number) {
    item.rotation.set(0, angle, 0);
    item.position.set(x, 0.029, z);
    item.scale.set(w, 1, l);
    item.updateMatrix();
    shades.setMatrixAt(shades.count++, item.matrix);
  }
  function begin(before: Frame, next: Frame, enabled: boolean) {
    shades.count = snow.count = 0;
    if (!enabled || next.tick < before.tick || next.phase !== "play" || next.event === "faceoff") {
      stops = [];
      return;
    }
    if (next.tick === before.tick) return;
    stops = stops.filter((s) => next.tick - s.tick <= 4);
    for (const a of before.players) {
      const b = next.players.find((b) => b.i === a.i);
      if (!b || stops.some((s) => s.id === a.i)) continue;
      const stop = brake(a, b, (next.tick - before.tick) / 5);
      if (stop) stops.push({ ...stop, tick: next.tick });
    }
  }
  function finish(tick: number, puck: Vector3) {
    const w = 0.55 + Math.min(0.42, puck.y * 0.15);
    shade(puck.x, puck.z, 0, w, w);
    shades.instanceMatrix.needsUpdate = true;
    for (const s of stops) {
      const time = (tick - s.tick) / 5;
      if (time < 0 || time > 0.72) continue;
      for (let i = 0; i < 21 && snow.count < snow.instanceMatrix.count; i++) {
        const phase = s.id * 47 + s.tick * 13 + i * 2.39;
        const lateral = Math.sin(phase),
          up = 0.5 + 0.5 * Math.cos(phase * 1.38);
        const y = 0.075 + (3 + up * 8) * s.force * time - 16.09 * time * time;
        if (y < 0.02) continue;
        const along = 0.34 + time * s.force * (7 + 4 * Math.sin(phase * 3));
        const out = (0.42 + time * 4) * lateral;
        item.position.set(s.x + s.dx * along - s.dz * out, y, s.z + s.dz * along + s.dx * out);
        item.rotation.set(phase, time * 9, phase * 3);
        item.scale.setScalar((0.035 + up * 0.045) * (1 - time));
        item.updateMatrix();
        snow.setMatrixAt(snow.count++, item.matrix);
      }
    }
    if (snow.count) snow.instanceMatrix.needsUpdate = true;
  }
  function foot(root: Object3D, ankle: Vector3, yaw = 0) {
    point
      .copy(ankle)
      .multiplyScalar(root.scale.x)
      .applyQuaternion(root.quaternion)
      .add(root.position);
    const lift = Math.max(0, (ankle.y - 0.16) * 5);
    // The contact patch is centred on the steel, 44 mm ahead of the ankle.
    const angle = root.rotation.y + yaw;
    const offset = 0.044 * root.scale.x;
    shade(
      point.x + Math.sin(angle) * offset,
      point.z + Math.cos(angle) * offset,
      angle,
      0.66 - lift * 0.42,
      1.61 - lift * 0.63,
    );
  }
  return { begin, foot, finish };
}
