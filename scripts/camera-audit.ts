/** Headless checks of the actual Three camera and scene interpolation.
 * Run from the repository root with node --import tsx scripts/camera-audit.ts.
 */
import { CameraDirector, Faces, selectCamera } from "@blipit/sports-core/stage";
import { frame, start, step, type Frame } from "@blipit/engine";
import { makeLeague, type Team } from "@blipit/league";
import { PerspectiveCamera, Vector3 } from "three";
import { benchStaff } from "../packages/scene3d/src/benchStaff";
import { actorView, seatEye } from "../packages/scene3d/src/cameras";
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
  "Seat · center",
  "Seat · corner",
  "Seat · goal",
];
const subjects = new Map<number, Eyes>();
// Use the real skeleton and animation without requesting any browser textures.
const portraits = new Faces();
portraits.make = async () => undefined;
const staff = benchStaff(teams, portraits, () => {});
const benches = teams.slice(0, 2).map((team, side) => {
  const roots = staff.group.children.slice(side * 3, side * 3 + 3);
  if (roots.length !== 3) throw Error("Expected three staff per bench");
  return roots.map((root) => {
    const head = root.getObjectByName("head");
    const chest = root.getObjectByName("spine_03");
    if (!head || !chest || !root.name.startsWith(team.abbr + " ")) throw Error("Missing staff rig");
    return { head, chest };
  });
});
// The seat controller reads and restores these attributes. Input and the
// response to manual panning are covered in the browser tests.
class AuditCanvas extends EventTarget {
  tabIndex = -1;
  style = { touchAction: "" };
  attrs = new Map<string, string>();
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
}
const projected = new Vector3();
const samples = { puck: 0, staff: 0, offender: 0, seat: 0, firstPerson: 0 };
const outsideBySubject = { ...samples };
const visible = (p: Vector3) =>
  Number.isFinite(p.x + p.y + p.z) && Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1;
let end = cameraEnd(0, game.puck.x);
function view(station: string, aspect: number, clubs: Team[]) {
  const target = new AuditCanvas() as unknown as HTMLCanvasElement;
  const seat = seatEye(station);
  const cam = new PerspectiveCamera(45, aspect, 0.08, 600);
  const adapter = hockeyCameras(clubs, () => end);
  const director = new CameraDirector(cam, target, adapter, () => {});
  let outside = 0,
    maximum = 0,
    worstTick = 0;
  function check(subject: keyof typeof samples, tick: number) {
    projected.project(cam);
    samples[subject]++;
    if (!visible(projected)) {
      outside++;
      outsideBySubject[subject]++;
    }
    const extent = Math.max(Math.abs(projected.x), Math.abs(projected.y));
    if (extent > maximum) {
      maximum = extent;
      worstTick = tick;
    }
  }
  return {
    project(f: Frame, jump: boolean, turn: boolean, drawAge: number) {
      const shot = coverage(f, station, false, undefined, drawAge);
      const cut = jump || (turn && ["Goal line", "High slot", "Crease"].includes(shot));
      director.show(shot, f, subjects, cut, dt);
      cam.updateMatrixWorld();
      if (shot === "Away bench" || shot === "Home bench") {
        const side = shot === "Away bench" ? 0 : 1;
        if (station !== "Director" || f.phase !== "intermission" || side !== (f.period % 2 ? 0 : 1))
          throw Error("Unexpected bench cut at tick " + f.tick);
        for (const { head, chest } of benches[side]) {
          head.getWorldPosition(projected);
          check("staff", f.tick);
          const y = projected.y;
          chest.getWorldPosition(projected);
          check("staff", f.tick);
          if (!(y - projected.y > 0.015))
            throw Error("Unrecognizable staff framing at tick " + f.tick);
        }
        return;
      }
      if (shot === "Penalty call") {
        const offender = f.players.find((a) => a.i === f.infraction);
        if (
          station !== "Director" ||
          f.phase !== "faceoff" ||
          !offender ||
          !f.penalized?.includes(offender.i)
        )
          throw Error("Missing assessed skater at tick " + f.tick);
        const height = clubs[offender.side].players[offender.slot].height / 72;
        for (const y of [0, 3 * height, 5.5 * height]) {
          projected.set(offender.x, y, offender.y);
          check("offender", f.tick);
          if (y === 3 * height && Math.abs(projected.x) > 0.5)
            throw Error("Off-center penalty at tick " + f.tick);
        }
        return;
      }
      if (
        seat &&
        (shot !== station ||
          Math.hypot(cam.position.x - seat.x, cam.position.y - seat.y, cam.position.z - seat.z) >
            1e-6)
      )
        throw Error("Moved from " + station + " at tick " + f.tick);
      projected.set(f.puck.x, 0.049 + Math.max(0, f.puck.z), f.puck.y);
      check(seat ? "seat" : "puck", f.tick);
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
const releaseCamera = new PerspectiveCamera();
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
      const name = actorView(teams, actor.side, actor.slot);
      const actors = new Map([[actor.i, { center, player: actor }]]);
      const program = selectCamera(playerCamera, name, current, actors, 16 / 9, 0);
      if (program.kind !== "subject" || program.id !== actor.i)
        throw Error("Lost player view at tick " + current.tick);
      const pov = program.shot;
      const dx = pov.target[0] - center.x,
        dz = pov.target[2] - center.z;
      if (!(Math.hypot(dx, dz) > 5 && dx * current.puck.vx + dz * current.puck.vy > 0))
        throw Error("Off-axis release at tick " + current.tick);
      const speed = Math.hypot(current.puck.vx, current.puck.vy);
      releaseCamera.position.set(...pov.eye);
      releaseCamera.lookAt(...pov.target);
      releaseCamera.fov = pov.fov;
      releaseCamera.near = pov.near ?? 1;
      releaseCamera.updateMatrixWorld();
      for (const aspect of [16 / 9, 1, 0.55]) {
        releaseCamera.aspect = aspect;
        releaseCamera.updateProjectionMatrix();
        projected
          .set(
            actor.x + (5.5 * current.puck.vx) / speed,
            Math.max(0.8, current.puck.z),
            actor.y + (5.5 * current.puck.vy) / speed,
          )
          .project(releaseCamera);
        samples.firstPerson++;
        if (!visible(projected)) outsideBySubject.firstPerson++;
      }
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
    if (shot === "Away bench" || shot === "Home bench") {
      staff.update(f);
      staff.group.updateMatrixWorld(true);
    }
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
portraits.dispose();
const outside = Object.values(outsideBySubject).reduce((n, x) => n + x, 0);
console.table(
  Object.entries(samples).map(([subject, projections]) => ({
    subject,
    projections,
    outside: outsideBySubject[subject as keyof typeof samples],
  })),
);
console.log({
  seed,
  ticks: game.tick,
  cameraViews: count,
  outside,
  resets,
  releases,
  cuts,
  flashes,
});
if (!samples.staff || !samples.offender || !samples.seat)
  throw Error("Incomplete subject coverage in " + seed);
if (!releases || !resets || outside || flashes) process.exitCode = 1;
