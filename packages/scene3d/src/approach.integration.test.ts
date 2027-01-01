import { expect, it } from "vitest";
import {
  assess,
  dir,
  frame,
  score,
  shootout,
  start,
  startPenaltyShot,
  step,
  type Frame,
  type Game,
} from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { PerspectiveCamera, Vector3 } from "three";
import { cameraEnd, coverage, replayAngle, resetShot } from "./coverage";
import { approachShot, hockeyCameras } from "./director";
import { keeperRead } from "./athlete/goalie";
import { goalPuck, heldByGoalie } from "./goalPuck";
import { orient, strideState } from "./motion";

const [away, home] = makeLeague("approach");
const adapter = hockeyCameras([away, home]);
function inPicture(f: Frame, direction: number, aspect: number) {
  const view = approachShot(f, aspect);
  // Exercise the actual broadcast preset too. The ordinary reverse camera
  // follows the puck alone and can miss the goalie until the shot is away.
  const live = adapter.shot("High slot", f, aspect, 0);
  expect(live).toMatchObject({ eye: view.eye, target: view.target, fov: view.fov });
  expect(view.eye[0] * direction).toBeGreaterThan(89);
  const camera = new PerspectiveCamera(Math.min(view.fov, 115), aspect, view.near ?? 1, 600);
  camera.position.set(...view.eye);
  camera.lookAt(...view.target);
  camera.updateMatrixWorld();
  const visible = (label: string, x: number, height: number, z: number) => {
    const screen = new Vector3(x, height, z).project(camera);
    const extent = Math.max(Math.abs(screen.x), Math.abs(screen.y), Math.abs(screen.z));
    expect(extent, `${label} at tick ${f.tick}, aspect ${aspect}`).toBeLessThanOrEqual(1);
  };
  // Include the goal frame's outer edges, in feet.
  for (const z of [-3.2, 3.2]) {
    visible("post", direction * 89, 0, z);
    visible("crossbar", direction * 89, 4.2, z);
  }
  const settled = goalPuck(f, f.tick);
  if (settled) visible("puck in mesh", settled.x, settled.y, settled.z);
  else visible("puck", f.puck.x, f.puck.z + 0.049, f.puck.y);
  for (const actor of f.players) {
    const role = actor.i === f.approach!.goalie ? "goalie" : "shooter";
    const player = [away, home][actor.side].players[actor.slot];
    visible(role + " skates", actor.x, 0, actor.y);
    visible(role + " head", actor.x, player.height / 12, actor.y);
  }
}

function finish(tape: Frame[], direction: number) {
  const motion = strideState(tape[0].approach!.goalie);
  const result = tape.find((f) => ["goal", "save"].includes(f.approach!.stage))!;
  for (const f of tape) {
    const goalie = f.players.find((p) => p.i === f.approach!.goalie)!;
    const player = [away, home][goalie.side].players[goalie.slot];
    const read = keeperRead(f, goalie, player.hand, player.height / 72);
    const lock = read && read.drive > 0.12 ? read.front : undefined;
    orient(motion, goalie, f, 0.2, f === tape[0], lock);
    // The puck can be behind the goalie. The hips must stay square to the
    // shooter even when replay starts directly on a frame after the goal.
    const square = (yaw: number) => -direction * Math.sin(yaw);
    expect(square(motion.yaw)).toBeGreaterThan(0.8);
    const elapsed = f.tick - result.tick;
    if (elapsed < 0) {
      expect(heldByGoalie(f)).toBe(false);
      expect(goalPuck(f, f.tick)).toBeUndefined();
    } else if (f.approach!.stage === "goal") {
      const paused = strideState(goalie.i);
      orient(paused, goalie, f, 0, true, lock);
      expect(square(paused.yaw)).toBeGreaterThan(0.8);
      expect(heldByGoalie(f)).toBe(false);
      const puck = goalPuck(f, f.tick)!;
      expect(puck.x * direction).toBeGreaterThan(89);
      expect(puck.x * direction).toBeLessThan(92.33);
      if (elapsed >= 5) expect(puck.y).toBeCloseTo(0.049);
    } else {
      expect(goalPuck(f, f.tick)).toBeUndefined();
      if (elapsed === 0) {
        expect(heldByGoalie(f)).toBe(false);
        expect(read?.contact).toBeGreaterThan(0);
      } else if (elapsed >= 2) expect(heldByGoalie(f)).toBe(true);
      if (elapsed >= 5) expect(read?.contact ?? 0).toBe(0);
    }
  }
}
function opening(seed: string) {
  const game = start(away, home, seed);
  for (let i = 0; i < 20 && game.phase !== "play"; i++) step(game);
  expect(game.phase).toBe("play");
  return game;
}

// Include the transition into the next attempt or the actual faceoff.
function attempt(game: Game, direction: 1 | -1) {
  const tape: Frame[] = [];
  const started = game.approach!.started;
  while (game.approach?.started === started && tape.length < 60) {
    tape.push(frame(game));
    step(game);
  }
  const next = frame(game);
  const last = tape.at(-1)!;
  expect(tape[0].puck.x).toBe(0);
  expect(tape.find((f) => f.wait === 4)?.approach?.stage).toBe("skate");
  expect(tape.some((f) => f.approach?.stage === "release")).toBe(true);
  expect(["goal", "save"]).toContain(last.approach?.stage);
  expect(resetShot(last, next)).toBe(true);
  finish(tape, direction);
  tape.push(next);

  // Begin with the other net selected. Pickup at center must override that
  // history, even when the puck is still stationary or a replay is scrubbed.
  let end = -direction;
  for (let i = 0; i < tape.length - 1; i++) {
    const f = tape[i];
    const keeper = f.players.find((p) => p.i === f.approach!.goalie)!;
    const jump = i === 0 || resetShot(tape[i - 1], f);
    if (i) expect(jump).toBe(false);
    end = cameraEnd(end, f.puck.x, jump, Math.sign(keeper.x));
    expect(end).toBe(direction);
    expect(coverage(f, "Director", false, undefined, i)).toBe("High slot");
    expect(replayAngle(tape, i)).toBe("High slot");
    expect(coverage(f, "Director", true, "High slot", i)).toBe("Wide");
    expect(coverage(f, "Rinkside", false, "High slot", i)).toBe("Rinkside");
    for (const aspect of [16 / 9, 0.75, 2.4, 0.56]) inPicture(f, direction, aspect);
  }
  return { next, result: last.approach!.stage, replay: replayAngle(tape, tape.length - 1) };
}

it.each([
  [0, 1, "angles-4", "goal"],
  [20, -1, "angles-4", "save"],
  [0, 1, "angles-5", "save"],
  [20, -1, "angles-5", "goal"],
] as const)(
  "keeps the reverse view on shooter %i toward %i for %s",
  (shooter, direction, seed, expected) => {
    const g = opening(seed);
    startPenaltyShot(g, shooter);
    const { next, result, replay } = attempt(g, direction);
    expect(result).toBe(expected);
    expect(next.approach).toBeUndefined();
    expect(next).toMatchObject({ phase: "faceoff", wait: 4 });
    expect(coverage(next, "Director", false, undefined, 40)).toBe("Draw");
    expect(replay).toBe("Draw");
  },
);

it.each([
  ["angles-3", "save", "goal"],
  ["angles-5", "save", "save"],
  ["angles-4", "goal", "goal"],
])("cuts directly between shootout ends at the next pickup in %s", (seed, a, b) => {
  const g = opening(seed);
  g.period = 4;
  shootout(g, true);
  const first = attempt(g, 1);
  expect(first.result).toBe(a);
  expect(first.next.approach).toMatchObject({ stage: "setup", kind: "shootout" });
  expect(first.replay).toBe("High slot");
  expect(attempt(g, -1).result).toBe(b);
});

it.each([
  [1, "release"],
  [4, "final"],
] as const)("finds the period %i goal even when the last event is %s", (period, event) => {
  const g = opening("anchor");
  g.period = period;
  while (g.periods.length < period) g.periods.push([0, 0]);
  assess(g, 20, "Minor", "Holding");
  const direction = dir(g, 0);
  g.puck.x = direction * 77;
  const shot = frame(g);
  g.tick++;
  g.puck.x = direction * 89.125;
  score(g, 0);
  const crossing = frame(g);
  expect(crossing.approach).toBeUndefined();
  expect(crossing.event).toBe(event);
  expect(crossing.wait).toBe(20);
  expect(replayAngle([shot, crossing], 0)).toBe("Goal line");
  expect(replayAngle([shot, crossing], 1)).toBe("Goal line");
  expect(replayAngle([{ ...crossing, signal: "Intermission" }], 0)).toBe("Rinkside");
});
