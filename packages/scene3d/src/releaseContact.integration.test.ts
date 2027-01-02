import { expect, it } from "vitest";
import { Line3, Triangle, Vector3, type BufferGeometry } from "three";
import { frame, info, start, step, type Frame } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { jointsOf } from "@blipit/sports-core/stage";
import { shaft } from "./athlete/stick";
import { skaterBladeYaw, skaterHeel } from "./bladeContact";
import { sample } from "./director";
import { followThrough } from "./followThrough";
import { orient, strideState } from "./motion";
import { puckShoulder } from "./puckModel";
import { skating } from "./skate";

const [away, home] = makeLeague();
function releaseFrames(seed: string, tick: number) {
  const game = start(away, home, seed);
  for (let i = 1; i < tick; i++) step(game);
  const before = frame(game);
  step(game);
  const after = frame(game);
  expect(before.puck.owner).toBe(game.last);
  expect(after.puck.owner).toBe(-1);
  return { before, after, id: game.last, player: info(game, game.last) };
}

// Measure against the curved tape, independent of the heel target formula.
function distanceToBlade(geometry: BufferGeometry, puck: Vector3) {
  const { position } = geometry.attributes;
  const ids = geometry.index!.array;
  const face = new Triangle(),
    near = new Vector3();
  let distance = Infinity;
  for (let i = 0; i < ids.length; i += 3) {
    face.setFromAttributeAndIndices(position, ids[i], ids[i + 1], ids[i + 2]);
    distance = Math.min(distance, face.closestPointToPoint(puck, near).distanceTo(puck));
  }
  return distance;
}

it.each([
  ["save168", 34, "shoot", "L"],
  ["goalie72", 21, "shoot", "L"],
  ["release35", 36, "shoot", "R"],
  ["goalie8", 27, "pass", "L"],
  ["goalie8", 33, "pass", "R"],
] as const)(
  "keeps the blade on the puck for %s/%i %s (%s), through playback and seek",
  (seed, tick, action, hand) => {
    const { before, after, id, player } = releaseFrames(seed, tick);
    expect(player.hand).toBe(hand);
    const height = player.height / 72;
    const { blade } = shaft(player, false);
    blade.geometry.rotateY(skaterBladeYaw(hand));
    const subject = (f: Frame) => f.players.find((a) => a.i === id)!;
    expect(subject(after).action).toBe(action);
    for (const steps of [0, 6, 12]) {
      const m = strideState(id);
      if (steps) orient(m, subject(before), before, 0, true);
      for (let i = 0; i <= steps; i++) {
        const f = steps ? sample(before, after, i / steps) : after;
        const a = subject(f);
        const bearing = orient(m, a, f, i ? 0.2 / steps : 0, !steps);
        const d = (Math.hypot(f.puck.x - a.x, f.puck.y - a.y) * 0.3048) / height;
        const x = Math.sin(bearing) * d,
          z = Math.cos(bearing) * d;
        const heel = skaterHeel(hand, x, z, height);
        const release = followThrough({ tick, shot: action === "shoot", heel }, f.tick);
        const { toe, body, crown, grip } = skating({
          t: m.gait,
          edge: m.edge,
          drive: m.drive,
          backward: m.backward,
          yaw: m.yaw,
          aim: bearing,
          hand,
          pace: Math.min(1, m.speed / 21),
          swing: release?.swing ?? 0,
          release,
          goalie: false,
          official: false,
          butterfly: 0,
          check: 0,
        });
        // At contact, the top hand leads from outside the hip and the
        // guide braces across the body. Reject a short upright pole.
        if (i === steps) {
          const run = (toe[0] - crown[0]) * (hand === "L" ? 1 : -1);
          // Leave space for the steering arm while the guide drives through
          // the lane between the knees, clear of the opposite hip.
          const guide = new Vector3(...crown).lerp(new Vector3(...toe), grip.lower);
          expect((guide.x - body.pelvis[0]) * (hand === "L" ? 1 : -1)).toBeGreaterThan(-0.02);
          expect(guide.z - body.pelvis[2]).toBeGreaterThan(0.5);
          expect(run * (grip.lower - grip.upper)).toBeGreaterThan(0.23);
          expect(Math.hypot(toe[2] - crown[2], run)).toBeGreaterThan(0.72);
          expect(Math.hypot(toe[2] - crown[2], run, toe[1] - crown[1])).toBeGreaterThan(1.27);
          const joints = jointsOf(body);
          for (const left of [true, false]) {
            const top = left !== (hand === "L");
            const elbow = new Vector3(...(left ? joints.lowerarm_l : joints.lowerarm_r));
            const wrist = new Vector3(...(left ? joints.hand_l : joints.hand_r));
            const gripPoint = new Vector3(...crown).lerp(
              new Vector3(...toe),
              top ? grip.upper : grip.lower,
            );
            const forearm = wrist.clone().sub(elbow);
            expect(forearm.angleTo(gripPoint.sub(wrist))).toBeLessThan(Math.PI / 9);
          }
        }
        const puck = new Vector3(x, (puckShoulder.y * 0.3048) / height, z).sub(new Vector3(...toe));
        const gap = distanceToBlade(blade.geometry, puck) * height - puckShoulder.radius * 0.3048;
        expect(Math.abs(gap), "metres at " + f.tick).toBeLessThan(0.00015);
        const joints = jointsOf(body);
        expect(new Vector3(...body.handL).distanceTo(new Vector3(...joints.hand_l))).toBeLessThan(
          0.01,
        );
        expect(new Vector3(...body.handR).distanceTo(new Vector3(...joints.hand_r))).toBeLessThan(
          0.01,
        );
      }
    }
    blade.geometry.dispose();
    blade.material.dispose();
  },
);

it("does not turn nearby skaters, or keep a shooter tracking an airborne or distant puck", () => {
  const { after, id } = releaseFrames("save168", 34);
  const shooter = after.players.find((a) => a.i === id)!;
  const travel = Math.atan2(shooter.vx, shooter.vy);
  for (const [a, puck] of [
    [{ ...shooter, i: id + 1, action: "skate" }, after.puck],
    [shooter, { ...after.puck, owner: id + 1 }],
    [shooter, { ...after.puck, z: 0.2 }],
    [shooter, { ...after.puck, y: shooter.y + 15 }],
  ] as const) {
    const m = strideState(a.i);
    orient(m, a, { ...after, puck }, 0, true);
    expect(m.yaw).toBeCloseTo(travel, 6);
  }
});

it("releases the carrying pose even if the shot action outlasts contact", () => {
  const { after, id } = releaseFrames("save168", 34);
  const shooter = after.players.find((a) => a.i === id)!;
  const travel = Math.atan2(shooter.vx, shooter.vy);
  const m = strideState(id);
  orient(m, shooter, after, 0, true);
  expect(Math.abs(m.yaw - travel)).toBeGreaterThan(1);
  // Extrapolate a low shot without a goalie and repeat the old action.
  for (let i = 1; i <= 6; i++) {
    const t = i / 5;
    const a = { ...shooter, x: shooter.x + shooter.vx * t, y: shooter.y + shooter.vy * t };
    const p = after.puck;
    const puck = { ...p, x: p.x + p.vx * t, y: p.y + p.vy * t };
    orient(m, a, { ...after, tick: after.tick + i, puck }, 0.2, false);
  }
  expect(m.yaw).toBeCloseTo(travel, 4);
});

// Drive the same orientation, grip and blade target on every interpolated
// frame, including the first frame after a replay seek.
function carrierPose(game: ReturnType<typeof start>, id: number) {
  const p = info(game, id);
  const m = strideState(id);
  return (f: Frame, dt: number, snap = false) => {
    const a = f.players.find((v) => v.i === id)!;
    const aim = orient(m, a, f, dt, snap);
    const distance = (Math.hypot(f.puck.x - a.x, f.puck.y - a.y) * 0.3048 * 72) / p.height;
    const heel = skaterHeel(
      p.hand,
      Math.sin(aim) * distance,
      Math.cos(aim) * distance,
      p.height / 72,
    );
    const { body, grip, toe, crown } = skating({
      t: m.gait,
      edge: m.edge,
      drive: m.drive,
      backward: m.backward,
      yaw: m.yaw,
      aim,
      hand: p.hand,
      pace: Math.min(1, m.speed / 21),
      swing: 0,
      support: m.support,
      blade: f.puck.owner === id ? heel : undefined,
      goalie: false,
      official: false,
      butterfly: 0,
      check: 0,
    });
    return {
      distance,
      body,
      puck: new Vector3(
        Math.sin(aim) * distance,
        (puckShoulder.y * 0.3048 * 72) / p.height,
        Math.cos(aim) * distance,
      ),
      guide: new Vector3(...jointsOf(body).hand_r),
      loose: grip.loose,
      heel,
      toe,
      crown,
    };
  };
}
it("waits for the goalie8 pass to come within reach before locking the guide hand", () => {
  const game = start(away, home, "goalie8");
  while (game.tick < 27) step(game);
  const before = frame(game);
  step(game);
  const flying = frame(game);
  step(game);
  const receiving = frame(game);
  step(game);
  const carried = frame(game);
  const id = receiving.puck.owner;
  expect(id).toBe(2);
  expect(flying.puck.owner).toBe(-1);
  const at = carrierPose(game, id);
  at(before, 0, true);
  const waiting = at(flying, 0.2);
  const first = at(sample(flying, receiving, 0), 0);
  expect(first.distance).toBeGreaterThan(3);
  expect(waiting.loose).toBeGreaterThan(0.8);
  // A change of discrete owner at the same instant cannot move either hand.
  expect(first.guide.distanceTo(waiting.guide)).toBeLessThan(0.001);
  expect(first.crown).toEqual(waiting.crown);
  expect(first.toe).toEqual(waiting.toe);
  let last = first;
  for (const [a, b] of [
    [flying, receiving],
    [receiving, carried],
  ]) {
    for (let i = 1; i <= 12; i++) {
      const next = at(sample(a, b, i / 12), 1 / 60);
      expect(next.guide.distanceTo(last.guide)).toBeLessThan(0.16);
      last = next;
    }
  }
  expect(last.loose).toBe(0);
  expect(last.toe).toEqual(last.heel);
});

it("keeps the established winter0 carry through a tight turn and a fresh replay seek", () => {
  const game = start(away, home, "winter0");
  const id = 2;
  const p = info(game, id);
  const { blade } = shaft(p, false);
  blade.geometry.rotateY(skaterBladeYaw(p.hand));
  while (game.tick < 143) step(game);
  const at = carrierPose(game, id);
  const seek = carrierPose(game, id);
  let before = frame(game);
  at(before, 0, true);
  while (game.tick < 151) {
    step(game);
    const after = frame(game);
    for (let i = 1; i <= 12; i++) {
      const f = sample(before, after, i / 12);
      const live = at(f, 1 / 60);
      if (f.tick < 150) continue;
      expect(f.puck.owner).toBe(id);
      for (const pose of [live, seek(f, 0, true)]) {
        expect(pose.loose).toBe(0);
        expect(pose.toe, "heel at tick " + f.tick).toEqual(pose.heel);
        const relative = pose.puck.clone().sub(new Vector3(...pose.toe));
        const clearance =
          (distanceToBlade(blade.geometry, relative) * p.height) / 72 -
          puckShoulder.radius * 0.3048;
        expect(Math.abs(clearance), "puck clearance at tick " + f.tick).toBeLessThan(0.00015);
        const joints = jointsOf(pose.body);
        const stick = new Line3(new Vector3(...pose.crown), new Vector3(...pose.toe));
        for (const [ankle, knee, wrist, goal] of [
          [joints.foot_l, joints.calf_l, joints.hand_l, pose.body.handL],
          [joints.foot_r, joints.calf_r, joints.hand_r, pose.body.handR],
        ]) {
          expect(new Vector3(...wrist).distanceTo(new Vector3(...goal))).toBeLessThan(0.01);
          // Measure the line of the shaft against the padded lower leg.
          const shin = new Line3(new Vector3(...ankle), new Vector3(...knee));
          for (let n = 0; n <= 10; n++) {
            const pt = shin.at(n / 10, new Vector3());
            expect(
              stick.closestPointToPoint(pt, true, new Vector3()).distanceTo(pt),
              "shin at tick " + f.tick,
            ).toBeGreaterThan(0.1);
          }
        }
      }
    }
    before = after;
  }
  blade.geometry.dispose();
  blade.material.dispose();
});
