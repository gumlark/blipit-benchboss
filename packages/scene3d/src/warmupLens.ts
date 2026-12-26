import type { Vec3 } from "@blipit/sports-core/stage";
import type { Frame } from "@blipit/engine";

export type Lens = { eye: Vec3; target: Vec3; fov: number };
export type WarmupShot = Lens & { cut: string };
type Input = { still?: Lens; warmup?: WarmupShot; camera: string; reduced: boolean };

/** A coach can replace a starter during a paused warmup. New frames with
 * the same identities must leave the current camera interpolation intact. */
export function changedLineup(before: Frame, after: Frame) {
  if (before === after || before.tick !== after.tick) return false;
  return (
    after.tick === 0 ||
    before.players.length !== after.players.length ||
    before.players.some((player, index) => player.i !== after.players[index].i)
  );
}

const same = (a?: Lens, b?: Lens) =>
  a === b ||
  (!!a &&
    !!b &&
    a.fov === b.fov &&
    a.eye.every((v, i) => v === b.eye[i] && a.target[i] === b.target[i]));

function between(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Warmup shots run on the same sample clock as the skaters. A change of
 * camera angle cuts the lens without teleporting players to their next pose. */
export function warmupLens() {
  let still: Lens | undefined;
  let source: WarmupShot | undefined;
  let from: WarmupShot | undefined;
  let to: WarmupShot | undefined;
  let reduced = false;

  function update(input: Input, advanced: boolean, discontinuity: boolean) {
    const shot = !input.still && input.camera === "Director" ? input.warmup : undefined;
    const handoff = !!shot !== !!source;
    const cut = shot?.cut !== source?.cut || input.reduced !== reduced || discontinuity;
    const redraw = !same(input.still, still) || !same(shot, source) || cut;
    const leavingStill = !!still && !input.still;
    if (cut || (!input.reduced && (advanced || redraw))) {
      from = cut || !advanced ? shot : to;
      to = shot;
    }
    still = input.still;
    source = shot;
    reduced = input.reduced;
    return { redraw, handoff, leavingStill };
  }

  function sample(t: number): Lens | undefined {
    if (still) return still;
    if (!to || !from || t >= 1 || from === to) return to;
    return {
      eye: between(from.eye, to.eye, t),
      target: between(from.target, to.target, t),
      fov: from.fov + (to.fov - from.fov) * t,
    };
  }
  return { update, sample };
}
