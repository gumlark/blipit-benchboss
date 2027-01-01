import type { Actor } from "@blipit/engine";
import { Vector3, type Object3D } from "three";

type Subject = {
  root: Object3D;
  head: Object3D;
};

// Use the visor, not the point above the skates. When a skater leans or a
// goalie drops, that fixed point would look down on disconnected sleeves.
export function visorPosition(head: Object3D) {
  return head.localToWorld(new Vector3(0, 0.024, 0.114));
}

// Leave the whole sweater and both arms attached. Hide only the parts
// around the eye and restore them before posing the next frame.
export function handCam() {
  let previous: Object3D | undefined;
  return (model?: Subject, actor?: Actor) => {
    if (previous) previous.visible = true;
    previous = undefined;
    if (!model || !actor) return;
    if (actor.i >= 40 || actor.action === "bench" || actor.action === "fight") {
      // Arena recomputes root visibility from the lineup each frame.
      model.root.visible = false;
      return;
    }
    previous = model.head;
    previous.visible = false;
  };
}
