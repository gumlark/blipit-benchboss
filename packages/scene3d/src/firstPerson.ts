import type { Actor } from "@blipit/engine";
import type { BufferGeometry, Object3D } from "three";

type Subject = {
  root: Object3D;
  head: Object3D;
  geometry: BufferGeometry;
  sleeves: number;
};

// A player looking down sees the same animated arms, gloves and blade as
// the broadcast. Hide the head and torso around the eye without parenting
// a second, unrelated stick to the lens. Restore before posing the next frame.
export function handCam() {
  let previous: Subject | undefined;
  let start = 0,
    count = 0;
  return (model?: Subject, actor?: Actor) => {
    if (previous) {
      previous.head.visible = true;
      previous.geometry.setDrawRange(start, count);
      previous = undefined;
    }
    if (!model || !actor) return;
    if (actor.i >= 40 || actor.action === "bench" || actor.action === "fight") {
      // Arena recomputes root visibility from the lineup each frame.
      model.root.visible = false;
      return;
    }
    previous = model;
    const { geometry, head, sleeves } = model;
    head.visible = false;
    start = geometry.drawRange.start;
    count = geometry.drawRange.count;
    geometry.setDrawRange(sleeves, start + count - sleeves);
  };
}
