/** Headless checks of the actual Three camera and scene interpolation.
 * Run from the repository root with node --import tsx scripts/camera-audit.ts.
 */
import { CameraDirector } from "@blipit/sports-core/stage";
import { frame, start, step, type Frame } from "@blipit/engine";
import { makeLeague, type Team } from "@blipit/league";
import { PerspectiveCamera, Vector3 } from "three";
import { cameraEnd, coverage, resetShot } from "../packages/scene3d/src/coverage";
import { hockeyCameras, sample, type Eyes } from "../packages/scene3d/src/director";

const seed = process.argv[2] ?? "winter0";
const teams = makeLeague();
const game = start(teams[0], teams[1], seed);
const subsamples = 4;
const dt = 0.2 / subsamples;
const stations = [
  "Director",
  "Wide",
  "Rinkside",
  "Goal line",
  "High slot",
  "Draw",
  "End zone",
  "Overhead",
];
const subjects = new Map<number, Eyes>();
// These views have no browser controls. A real renderer is unnecessary for
// projecting world points through a PerspectiveCamera.
const target = new EventTarget() as HTMLCanvasElement;
const puck = new Vector3();
let end = cameraEnd(0, game.puck.x);
function view(station: string, aspect: number, clubs: Team[]) {
  const cam = new PerspectiveCamera(45, aspect, 0.08, 600);
  const adapter = hockeyCameras(clubs, () => end);
  const director = new CameraDirector(cam, target, adapter, () => {});
  let outside = 0,
    maximum = 0,
    worstTick = 0;
  return {
    project(f: Frame, jump: boolean, turn: boolean, drawAge: number) {
      const shot = coverage(f, station, false, undefined, drawAge);
      const cut = jump || (turn && ["Goal line", "High slot", "Crease"].includes(shot));
      director.show(shot, f, subjects, cut, dt);
      cam.updateMatrixWorld();
      puck.set(f.puck.x, 0.049 + Math.max(0, f.puck.z), f.puck.y).project(cam);
      const extent = Math.max(Math.abs(puck.x), Math.abs(puck.y));
      if (!Number.isFinite(extent + puck.z) || extent > 1 || Math.abs(puck.z) > 1) outside++;
      if (extent > maximum) {
        maximum = extent;
        worstTick = f.tick;
      }
    },
    result() {
      director.dispose();
      return {
        station,
        aspect: +aspect.toFixed(3),
        outside,
        maximum: +maximum.toFixed(4),
        worstTick,
      };
    },
  };
}
const views = stations.flatMap((station) =>
  [16 / 9, 1, 0.55].map((aspect) => view(station, aspect, teams)),
);
const playerCamera = hockeyCameras(teams);
let previous = frame(game),
  drawTick = -100,
  count = 0,
  releases = 0,
  resets = 0;
let station = "",
  dwell = 0,
  cuts = 0,
  flashes = 0;
while (game.tick < 18000 && game.phase !== "final") {
  step(game);
  const current = frame(game);
  const reset = resetShot(previous, current);
  if (reset) {
    resets++;
    drawTick = -100;
  }
  if (current.event === "faceoff" || (previous.phase === "faceoff" && current.phase === "play"))
    drawTick = current.tick;
  const event = game.events.at(-1);
  if (event?.tick === current.tick && (event.kind === "pass" || event.kind === "shot")) {
    const actor = current.players.find((p) => p.i === event.player);
    if (actor && Math.hypot(actor.x - current.puck.x, actor.y - current.puck.y) < 0.01) {
      const h = teams[actor.side].players[actor.slot].height / 72;
      const center = new Vector3(actor.x, h * 5.18, actor.y);
      const pov = playerCamera.follow!(current, actor.i, { center, player: actor }, 16 / 9);
      const dx = pov.target[0] - center.x,
        dz = pov.target[2] - center.z;
      if (!(Math.hypot(dx, dz) > 5 && dx * current.puck.vx + dz * current.puck.vy > 0))
        throw Error("Off-axis release at tick " + current.tick);
      releases++;
    }
  }
  for (let n = 0; n < subsamples; n++) {
    const f = sample(previous, current, n / subsamples);
    if (reset && f.tick !== current.tick)
      throw Error("Interpolated hard cut at tick " + current.tick);
    const prior = end;
    end = cameraEnd(end, f.puck.x, reset);
    const shot = coverage(f, "Director", false, undefined, f.tick - drawTick);
    if (shot !== station) {
      if (station) cuts++;
      if (dwell === 1) flashes++;
      station = shot;
      dwell = 0;
    }
    dwell++;
    for (const view of views) view.project(f, reset, prior !== end, f.tick - drawTick);
    count += views.length;
  }
  previous = current;
}
const results = views.map((v) => v.result());
console.table(results);
const outside = results.reduce((n, r) => n + r.outside, 0);
console.log({ seed, ticks: game.tick, count, outside, resets, releases, cuts, flashes });
if (!releases || !resets || outside || flashes) process.exitCode = 1;
