import type { Frame } from "@blipit/engine";
import { artwork } from "@blipit/sports-core/stage";
import {
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  type PerspectiveCamera,
  type Vector3,
} from "three";

// NHL Rule 13.1. Keep both dimensions in rink feet, independent of the skater.
const radius = 1.5 / 12;
const thickness = 1 / 12;
const rows = 12;
export const puckRestHeight = 0.049;
// The outermost ring below the bevel is the first contact on a flat carry.
export const puckShoulder = { radius, y: puckRestHeight + thickness * (0.5 - 1 / rows) };
type Sample = Pick<Frame, "puck" | "tick">;

/** A shallow bevel catches the light. Both printed faces and the knurled
 * wall share a texture, so a close-up still only needs one puck draw. */
export function puckGeometry() {
  const geometry = new CylinderGeometry(radius, radius, thickness, 48, rows);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const sign = Math.sign(y);
    const edge = Math.abs(y) > thickness / 2 - 0.0001;
    const cap = Math.abs(normal.getY(i)) > 0.99;
    if (edge) {
      const bevel = (radius - 0.006) / radius;
      position.setXYZ(i, position.getX(i) * bevel, y, position.getZ(i) * bevel);
      if (!cap) normal.setXYZ(i, normal.getX(i) * 0.6, sign * 0.8, normal.getZ(i) * 0.6);
    }
    if (cap)
      uv.setXY(
        i,
        (128 + (100 * position.getX(i)) / radius) / 256,
        1 - (108 + (sign * 100 * position.getZ(i)) / radius) / 256,
      );
    else uv.setY(i, (4 + 24 * uv.getY(i)) / 256);
  }
  return geometry;
}

function rubber(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#111820";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "#42484f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(128, 108, 87, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.strokeStyle = "#bfccd3";
  ctx.beginPath();
  ctx.arc(128, 108, 76, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff9e8";
  ctx.font = "900 48px Georgia, serif";
  ctx.fillText("BlipIt", 128, 112, 133);
  ctx.font = "800 17px sans-serif";
  ctx.fillText("HOCKEY", 128, 138, 110);
  ctx.fillStyle = "#0c1014";
  ctx.fillRect(0, 220, 256, 36);
  // Two offset hatch directions leave a molded diamond pattern on the rim.
  for (const direction of [-1, 1]) {
    ctx.strokeStyle = direction > 0 ? "#252d33" : "#05090b";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let x = -32; x < 296; x += 8) {
      ctx.moveTo(x, 220);
      ctx.lineTo(x + direction * 28, 256);
    }
    ctx.stroke();
  }
}

/** Approximation until angular momentum is recorded in the engine. Use the
 * sampled position for planar spin so seeking and holding never integrate
 * elapsed wall time. Free, airborne pucks can rock about two other axes. */
export function puckAttitude({ puck: p, tick }: Sample, lift = p.z, reduced = false) {
  const spin = p.x * 0.31 + p.y * 0.19 + 0.075 * Math.sin(p.x - p.y);
  const speed = Math.hypot(p.vx, p.vy);
  // Restrict tilt by the height available under the edge. A shot moving
  // fast and flat flies steadier than a chipped pass or vertical rebound.
  const clearance = Math.min(1, Math.max(0, lift) / radius);
  const movement = Math.min(1, (speed + Math.abs(p.vz)) / 12);
  const motion = reduced || p.owner >= 0 ? 0 : clearance * movement;
  if (!motion) return { spin, pitch: 0, roll: 0 };
  const pitchBias = Math.atan2(p.vz, Math.max(1, speed));
  const phase = (tick / 5) * 14 + spin;
  const wobble = 0.12 + 0.63 / (1 + speed / 30);
  return {
    spin,
    pitch: motion * (0.24 * pitchBias + 0.62 * wobble * Math.sin(phase)),
    roll: motion * 0.38 * wobble * Math.cos(phase * 1.17),
  };
}

/** A camera-facing visibility aid for shots where the puck would cover
 * fewer than three CSS pixels. It remains behind skaters and equipment. */
export function puckDotRadius(feetPerPixel: number) {
  return feetPerPixel * 1.5 > radius ? feetPerPixel * 1.5 : 0;
}

export function puckModel() {
  const puck = new Group();
  const disk = new Mesh(
    puckGeometry(),
    new MeshPhongMaterial({
      map: artwork(256, 256, rubber),
      specular: 0x2b3036,
      shininess: 20,
    }),
  );
  const dot = new Mesh(
    new CircleGeometry(1, 16),
    new MeshBasicMaterial({
      color: 0x08101b,
      transparent: true,
      opacity: 0.76,
      depthWrite: false,
    }),
  );
  puck.add(disk, dot);
  function updatePuck(
    frame: Sample,
    position: Vector3,
    camera: PerspectiveCamera,
    screenHeight: number,
    reduced: boolean,
    showDot: boolean,
  ) {
    const { spin, pitch, roll } = puckAttitude(frame, position.y - puckRestHeight, reduced);
    disk.rotation.set(pitch, spin, roll, "ZXY");
    const pixel =
      (2 * camera.position.distanceTo(position) * Math.tan((camera.fov * Math.PI) / 360)) /
      Math.max(180, screenHeight);
    const size = showDot ? puckDotRadius(pixel) : 0;
    dot.visible = size > 0;
    if (dot.visible) {
      dot.quaternion.copy(camera.quaternion);
      dot.scale.setScalar(size);
    }
  }
  return { puck, updatePuck };
}
