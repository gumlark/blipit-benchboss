import { Vector3, type Object3D } from "three";
import type { BodyPose } from "@blipit/sports-core/stage";

const unit = (x: number) => Math.max(0, Math.min(1, x));
const bound = (x: number, max: number) => Math.min(max, Math.max(-max, x));
type Turn = BodyPose["footRotL"];

function blade() {
  const previous = new Vector3(),
    current = new Vector3();
  let ready = false,
    correction = 0;
  let source: Turn, applied: Turn;
  return (
    ankle: BodyPose["footL"],
    turn: Turn,
    root: Object3D,
    dt: number,
    reset: boolean,
  ): Turn => {
    // A redraw may reuse the last pose. Never add its correction twice.
    if (turn !== applied) source = turn;
    if (
      ready &&
      !reset &&
      dt === 0 &&
      applied[0] === source[0] + correction &&
      applied[1] === source[1]
    ) {
      return applied;
    }
    if (reset || !ready || dt > 0) {
      // Arena positions the athlete directly in rink feet. Include the local
      // push, skater height and hip turn in the runner's travel over the ice.
      current
        .fromArray(ankle)
        .multiply(root.scale)
        .applyQuaternion(root.quaternion)
        .add(root.position);
      if (reset || !ready) correction = 0;
      else {
        const dx = current.x - previous.x,
          dz = current.z - previous.z;
        const weight = unit((Math.hypot(dx, dz) / dt - 2) / 5) * unit(1 - (ankle[1] - 0.16) / 0.03);
        // A runner can travel either way along its edge. Choose the nearest
        // axis so a backward C-cut never turns the boot through half a circle.
        const delta = Math.atan2(dx, dz) - root.rotation.y - source[0];
        const axis = 0.5 * Math.atan2(Math.sin(2 * delta), Math.cos(2 * delta));
        const target = bound(axis, 0.64) * 0.85 * weight;
        correction += bound(
          (target - correction) * (1 - Math.exp(-38 * dt)),
          Math.min(10 * dt, 0.35),
        );
      }
      previous.copy(current);
      ready = true;
    }
    applied = [source[0] + correction, source[1]];
    return applied;
  };
}

/** One tracker per skater. The pose solver still owns ankle height and pitch. */
export function runnerTracking() {
  const left = blade(),
    right = blade();
  return (body: BodyPose, root: Object3D, dt: number, reset: boolean): void => {
    body.footRotL = left(body.footL, body.footRotL, root, dt, reset);
    body.footRotR = right(body.footR, body.footRotR, root, dt, reset);
  };
}
