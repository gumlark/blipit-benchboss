import type { Frame } from "@blipit/engine";
import type { CameraShot, DirectorAdapter } from "@blipit/sports-core/stage";
import type { Eyes } from "./director";

/** Keep only the selected person's lens still. The clock, actor positions,
 * puck, display overlays and all manual controls keep using the live frame. */
export function reducedView(source: DirectorAdapter<Frame, number, Eyes>) {
  let station = "";
  let replay = false;
  let enabled = false;
  let anchor: { id: number; shot: CameraShot } | undefined;
  const adapter: typeof source = {
    ...source,
    follow(frame, id, eyes, aspect) {
      if (!enabled) return source.follow!(frame, id, eyes, aspect);
      if (anchor?.id !== id) anchor = { id, shot: source.follow!(frame, id, eyes, aspect) };
      return anchor.shot;
    },
  };
  // Use unsampled ticks. Repeated animation frames of one draw or one
  // attempt must not cut again as the interpolated tick changes.
  function prepare(
    name: string,
    reduced: boolean,
    inReplay: boolean,
    before: Frame,
    after: Frame,
    reset: boolean,
  ) {
    enabled = reduced && !!source.subjects?.has(name);
    const seek = inReplay !== replay || (inReplay && after.tick > before.tick + 1);
    // A fast step can skip the four-tick line-up entirely. If it was
    // already seen, keep that same shot through the drop.
    const restart =
      after.tick !== before.tick &&
      !after.approach &&
      (after.event === "faceoff" || (before.phase === "faceoff" && after.phase === "play")) &&
      !(before.phase === "faceoff" && before.wait !== undefined && before.wait <= 4);
    const cut = enabled && (seek || restart);
    if (!enabled || name !== station || reset || cut) anchor = undefined;
    station = name;
    replay = inReplay;
    return cut;
  }
  // The actor is hidden and the camera wears the gloves only while the
  // selected head still occupies this viewpoint. Distances are rink feet.
  function attached(id: number, eyes: Eyes) {
    if (!enabled) return true;
    if (anchor?.id !== id) return false;
    const [x, y, z] = anchor.shot.eye;
    return Math.hypot(eyes.center.x - x, eyes.center.y - y, eyes.center.z - z) < 0.75;
  }
  return { adapter, prepare, attached };
}
