import type { Frame } from "@blipit/engine";
import type { BodyPose, Vec3 } from "@blipit/sports-core/stage";

// Heights in inches, shared with the four officials' rigs. Local pose lengths
// are metres. Frame coordinates and contact positions use rink feet.
export const officialHeight = [72, 74, 70, 73] as const;
export const dropOfficial = (x: number) => (x === 0 ? 40 : x > 0 ? 42 : 43);
const feet = (id: number) => officialHeight[id - 40] / 72 / 0.3048;
const reach = 0.694;
const lateral = 0.089;
const release = 0.338;
const ice = 0.049;
const gravity = 9.80665 / 0.3048;
function smooth(t: number) {
  const p = Math.max(0, Math.min(1, t));
  return p * p * (3 - 2 * p);
}
export function drawPosition(f: Frame, id: number) {
  const scale = feet(id);
  return { x: f.puck.x + lateral * scale, y: f.puck.y - reach * scale };
}

/** A held puck follows the official's anatomical right hand until release.
 * The engine awards the draw on the next whole tick, and sample() cuts at
 * that event. Land at the very end of the last interpolated waiting frame. */
export function puckDrop(f: Frame, frameTick: number) {
  if (
    f.phase !== "faceoff" ||
    !f.wait ||
    f.wait < 1 ||
    f.puck.owner !== -1 ||
    f.approach ||
    f.fight ||
    !f.players.some((a) => a.action === "faceoff")
  )
    return;
  const official = dropOfficial(f.puck.x);
  const until = Math.max(0, (f.wait - 1 + frameTick - f.tick) / 5);
  const scale = feet(official);
  const ready = smooth((0.77 - until) / 0.37);
  const delivering = smooth((0.49 - until) / 0.152);
  const fall = Math.max(0, release - until);
  const recoil = smooth(fall / release);
  const localY = 1.05 + 0.081 * (1 - delivering) + 0.054 * (1 - ready);
  const releaseHeight = 1.05 * scale;
  const velocity = (releaseHeight - ice - 0.5 * gravity * release * release) / release;
  const height =
    fall === 0
      ? localY * scale
      : Math.max(ice, releaseHeight - velocity * fall - 0.5 * gravity * fall * fall);
  const setback = (1 - ready) * 0.195;
  const side = (1 - ready) * 0.077;
  const wrist: Vec3 = [
    -lateral - 0.047 - side - 0.134 * recoil,
    localY + 0.073 - 0.115 * Math.sin(Math.PI * recoil),
    reach - 0.067 - setback - 0.384 * recoil,
  ];
  return {
    official,
    x: f.puck.x - side * scale,
    z: f.puck.y - setback * scale,
    height,
    ready,
    recoil,
    wrist,
    fall,
  };
}
export type PuckDrop = NonNullable<ReturnType<typeof puckDrop>>;

export function releasePose(body: BodyPose, d: PuckDrop) {
  const bend = d.ready * (1 - 0.8 * d.recoil);
  body.pelvis = [0, 0.92 - 0.062 * bend, -0.047];
  body.pelvisRot = [0.025, 0.072 + 0.04 * bend, 0];
  body.chestRot = [-0.21 * bend, 0.122 + 0.215 * bend, 0.018];
  body.headRot = [0.14 * bend, 0.132 - 0.063 * bend, 0.016];
  body.footL = [0.224, 0.16, -0.126];
  body.footR = [-0.214, 0.16, 0.157];
  body.handR = d.wrist;
  body.handDirR = [0.22, -0.66, 0.7];
  body.palmR = [0.29, -0.72, -0.76];
  body.elbowR = [-0.86, -0.95, -0.09];
  body.gripR = 0.81 * (1 - smooth(d.fall / 0.06));
  body.handL = [0.348 + 0.062 * bend, 1.012 + 0.034 * bend, 0.131 - 0.164 * bend];
  body.handDirL = [-0.1, -0.98, 0.18];
  body.elbowL = [0.89, -0.37, -0.67];
}
