import { expect, it } from "vitest";
import { Line3, Plane, Vector3, type BufferGeometry } from "three";
import { puckGeometry, puckRestHeight } from "./puckModel";
import { shaft } from "./athlete/stick";
import { skaterBladeYaw, skaterHeel } from "./bladeContact";
import { jointsOf, type Vec3 } from "@blipit/sports-core/stage";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "@blipit/engine";
import { orient, strideState } from "./motion";
import { skating, type Stride } from "./skate";

const sprint: Stride = {
  t: 0,
  pace: 1,
  drive: 1,
  edge: 0,
  aim: 0,
  yaw: 0,
  swing: 0,
  official: false,
  goalie: false,
  hand: "L",
  check: 0,
  butterfly: 0,
};

it("loads the opposite hip during the push, recovers inside and keeps a runner on the ice", () => {
  const push = jointsOf(skating(sprint).body);
  const recovery = jointsOf(skating({ ...sprint, t: Math.PI / 2 }).body);
  const plant = jointsOf(skating({ ...sprint, t: Math.PI }).body);
  expect(Math.abs(push.pelvis[0] - push.foot_r[0])).toBeLessThan(0.05);
  expect(push.foot_l[0] - push.pelvis[0]).toBeGreaterThan(0.5);
  expect(push.foot_l[2]).toBeLessThan(-0.26);
  expect(recovery.foot_l[0]).toBeLessThan(0.17);
  expect(recovery.foot_l[1]).toBeGreaterThan(0.24);
  expect(Math.abs(plant.pelvis[0] - plant.foot_l[0])).toBeLessThan(0.05);
  expect(plant.head[2] - plant.pelvis[2]).toBeGreaterThan(0.34);
  for (const edge of [-1, 0, 1])
    for (const backward of [0, 1])
      for (let n = 0; n < 32; n++) {
        const body = skating({ ...sprint, t: (n * Math.PI) / 16, edge, backward }).body;
        const { foot_l, foot_r } = jointsOf(body);
        expect(Math.min(foot_l[1], foot_r[1])).toBeCloseTo(0.16, 5);
        if (backward) expect(Math.max(foot_l[1], foot_r[1])).toBeLessThan(0.18);
      }
});

it("carries both hands through a fixed-length release arc without changing a puck target", () => {
  for (const hand of ["L", "R"] as const) {
    for (const swing of [0, 0.25, 0.56, 0.8, 1]) {
      const { crown, toe } = skating({ ...sprint, hand, swing });
      expect(new Vector3(...crown).distanceTo(new Vector3(...toe))).toBeCloseTo(1.39, 5);
      if (swing === 1) expect(toe[2]).toBeGreaterThan(1.4);
    }
    for (const x of [-0.62, 0.09, 0.64]) {
      const blade = [x, 0.039, 0.88] as const;
      const { toe, body } = skating({ ...sprint, hand, blade });
      expect(toe).toEqual(blade);
      const joints = jointsOf(body);
      for (const [goal, actual] of [
        [body.handL, joints.hand_l],
        [body.handR, joints.hand_r],
      ])
        expect(new Vector3(...actual).distanceTo(new Vector3(...goal))).toBeLessThan(0.05);
    }
  }
});

it("keeps both forearms in reach on a backhand and through the shot arc", () => {
  for (const hand of ["L", "R"] as const) {
    const left = hand === "L";
    const moving = { ...sprint, hand, pace: 0.4, t: left ? 0 : Math.PI };
    for (const action of [
      { blade: [left ? -0.38 : 0.38, 0.039, 0.68] as const },
      { swing: 0.35 },
      { swing: 1 },
    ]) {
      const { body } = skating({ ...moving, ...action });
      const joints = jointsOf(body);
      for (const [wrist, elbow, target, fingers] of [
        [joints.hand_l, joints.lowerarm_l, body.handL, body.handDirL],
        [joints.hand_r, joints.lowerarm_r, body.handR, body.handDirR],
      ]) {
        const palm = new Vector3(...wrist);
        expect(palm.distanceTo(new Vector3(...target))).toBeLessThan(0.001);
        const arm = palm.sub(new Vector3(...elbow));
        const bend = arm.angleTo(new Vector3(...fingers));
        expect(bend).toBeLessThan((("blade" in action ? 50 : 35) * Math.PI) / 180);
      }
    }
  }
});

// Cut the actual blade triangles at puck height. Measuring the centerline
// alone would pass a blade running straight through the rubber.
function bladeMesh(hand: "L" | "R") {
  const p = makeLeague("blade-fit")[0].players[0];
  const { blade } = shaft({ ...p, hand }, false);
  blade.geometry.rotateY(skaterBladeYaw(hand));
  return blade.geometry;
}
const puckRings = (() => {
  const model = puckGeometry();
  const p = model.attributes.position;
  const byHeight = new Map<number, number>();
  for (let i = 0; i < p.count; i++) {
    const y = (p.getY(i) + puckRestHeight) * 0.3048;
    const radius = Math.hypot(p.getX(i), p.getZ(i)) * 0.3048;
    byHeight.set(y, Math.max(radius, byHeight.get(y) ?? 0));
  }
  model.dispose();
  return [...byHeight];
})();

function puckClearance(geometry: BufferGeometry, heel: Vec3, x: number, z: number, height: number) {
  const index = geometry.index!.array;
  const points = geometry.attributes.position;
  const offset = new Vector3(...heel);
  const vertices = Array.from({ length: points.count }, (_, i) =>
    new Vector3().fromBufferAttribute(points, i).add(offset).multiplyScalar(height),
  );
  let gap = Infinity;
  for (const [y, radius] of puckRings) {
    const puck = new Vector3(x * height, y, z * height);
    const plane = new Plane(new Vector3(0, 1, 0), -y);
    for (let i = 0; i < index.length; i += 3) {
      const section: Vector3[] = [];
      for (let k = 0; k < 3; k++) {
        const edge = new Line3(vertices[index[i + k]], vertices[index[i + ((k + 1) % 3)]]);
        const hit = plane.intersectLine(edge, new Vector3());
        if (hit) section.push(hit);
      }
      if (section.length < 2) continue;
      const nearest = new Line3(section[0], section[1]).closestPointToPoint(
        puck,
        true,
        new Vector3(),
      );
      gap = Math.min(gap, nearest.distanceTo(puck) - radius);
    }
  }
  return gap;
}

it("mirrors the entire skater blade curve through the toe", () => {
  const left = bladeMesh("L").attributes.position;
  const right = bladeMesh("R").attributes.position;
  const surface = Array.from({ length: right.count }, (_, i) =>
    new Vector3().fromBufferAttribute(right, i),
  );
  // A mirror test alone passes if both players point the toe back at
  // their skates. The blade continues toward the shooting side before
  // the tip hooks toward the forehand face.
  for (const [points, side] of [
    [left, 1],
    [right, -1],
  ] as const) {
    const center = (row: number) => {
      const sum = new Vector3();
      for (let i = row; i < row + 8; i++) sum.add(new Vector3().fromBufferAttribute(points, i));
      return sum.divideScalar(8);
    };
    const heel = center(0);
    const mid = center(16).sub(heel);
    const toe = center(points.count - 8).sub(heel);
    expect(side * toe.x).toBeGreaterThan(0.23);
    expect(toe.z).toBeGreaterThan(0.16);
    expect(side * mid.normalize().cross(toe).y).toBeLessThan(-0.025);
  }
  expect(left.count).toBe(right.count);
  for (let i = 0; i < left.count; i++) {
    const target = new Vector3(-left.getX(i), left.getY(i), left.getZ(i));
    expect(Math.min(...surface.map((p) => target.distanceTo(p)))).toBeLessThan(0.000001);
  }
});

it.each(["L", "R"] as const)(
  "carries on the %s blade surface without covering the puck",
  (hand) => {
    const blade = bladeMesh(hand);
    for (const inches of [64, 68, 72, 78, 82]) {
      const height = inches / 72;
      const radius = (Math.hypot(1.35, 1.4) * 0.3048) / height;
      for (const turn of [-0.62, 0, 0.62]) {
        const x = Math.sin(turn) * radius,
          z = Math.cos(turn) * radius;
        const heel = skaterHeel(hand, x, z, height);
        const { toe } = skating({ ...sprint, hand, blade: heel });
        expect(Math.abs(puckClearance(blade, toe, x, z, height))).toBeLessThan(0.0001);
      }
    }
  },
);

it("sets just two blades beside the landing spot, then puts the winner’s blade on the puck", () => {
  const [away, home] = makeLeague();
  const g = start(away, home, "winter0");
  while (g.wait > 1) step(g);
  const f = frame(g);
  const centres = f.players.filter((a) => {
    const m = strideState(a.i);
    orient(m, a, f, 0, true);
    return m.draw === 1;
  });
  expect(centres).toHaveLength(2);
  step(g);
  expect(centres.some((c) => c.i === g.puck.owner)).toBe(true);
  for (const c of centres) {
    const height = g.teams[c.side].players[c.slot].height / 72;
    const depth = (Math.hypot(f.puck.x - c.x, f.puck.y - c.y) * 0.3048) / height;
    const faceoff = { weight: 1, depth };
    for (const hand of ["L", "R"] as const) {
      const mesh = bladeMesh(hand);
      const contact = (won: boolean) => {
        const { body, toe } = skating({
          ...sprint,
          hand,
          pace: 0,
          faceoff,
          blade: won ? skaterHeel(hand, 0, depth, height) : undefined,
        });
        expect(body.pelvis[1]).toBeLessThan(0.8);
        return puckClearance(mesh, toe, 0, depth, height);
      };
      const setup = contact(false);
      expect(setup).toBeGreaterThan(0.005);
      expect(setup).toBeLessThan(0.035);
      expect(Math.abs(contact(true))).toBeLessThan(0.0001);
    }
  }
});

it("slides the guide up through a close crossover without locking or flipping either elbow", () => {
  for (const hand of ["L", "R"] as const) {
    const side = hand === "L" ? 1 : -1;
    const previous = new Map<string, Vector3>();
    for (let i = 0; i <= 60; i++) {
      const phase = (i * Math.PI) / 60;
      const u = 0.5 - 0.5 * Math.cos(phase);
      const { body, crown, toe, grip } = skating({
        ...sprint,
        hand,
        pace: 0.5,
        t: 2 * phase + (hand === "L" ? 0 : Math.PI),
        blade: [side * (0.6 - 1.02 * u), 0.04, 0.68 - 0.48 * u],
      });
      const j = jointsOf(body);
      const shoulders = new Vector3(...j.upperarm_l).lerp(new Vector3(...j.upperarm_r), 0.5);
      const spine = shoulders.clone().sub(new Vector3(...j.pelvis));
      for (const arm of ["l", "r"] as const) {
        const upper = (arm === "l") !== (hand === "L");
        const shoulder = new Vector3(...j[`upperarm_${arm}`]);
        const elbow = new Vector3(...j[`lowerarm_${arm}`]);
        const wrist = new Vector3(...j[`hand_${arm}`]);
        const gripPoint = new Vector3(...crown).lerp(
          new Vector3(...toe),
          upper ? grip.upper : grip.lower,
        );
        const forearm = wrist.clone().sub(elbow);
        const approach = gripPoint.sub(wrist);
        expect(approach.length()).toBeCloseTo(0.086, 3);
        expect(forearm.angleTo(approach)).toBeLessThan(Math.PI / 6);
        expect(elbow.clone().sub(shoulder).angleTo(forearm)).toBeGreaterThan(Math.PI / 12);
        // Check the turning torso, independent of which camera follows the skater.
        expect(elbow.clone().sub(shoulders).projectOnPlane(spine).length()).toBeGreaterThan(0.22);
        const last = previous.get(arm);
        if (last) expect(elbow.distanceTo(last)).toBeLessThan(0.04);
        previous.set(arm, elbow);
      }
    }
  }
});
