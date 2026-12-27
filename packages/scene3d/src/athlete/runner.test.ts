import { expect, it } from "vitest";
import { Group, Vector3 } from "three";
import { BONES, CharacterRig, Wardrobe } from "@blipit/sports-core/stage";
import { makeLeague } from "@blipit/league";
import { frame, start, step } from "@blipit/engine";
import { orient, strideState } from "../motion";
import { skating, type Stride } from "../skate";
import { legs } from "./skates";

const [team, visitor] = makeLeague("runner");
const stride: Stride = {
  t: 0,
  pace: 1,
  drive: 1,
  yaw: 0,
  edge: 0,
  aim: 0,
  swing: 0,
  hand: "L",
  butterfly: 0,
  official: false,
  goalie: false,
  check: 0,
};

// Measure the actual skinned vertices. Ankle targets alone miss a pitched
// toe cutting into the ice or a boot that cannot reach its target.
function fit(near: boolean, official: boolean, height = 72) {
  const rig = new CharacterRig();
  const w = new Wardrobe();
  legs({
    w,
    team,
    p: team.players[0],
    base: team.home,
    trim: team.secondary,
    accent: team.primary,
    trousers: "#142038",
    official,
    goalie: false,
    near,
    line: false,
    build: 0,
    muscle: 0,
  });
  const body = w.dress(rig);
  const root = new Group();
  root.scale.setScalar(height / 72 / 0.3048);
  root.add(body);
  const { skinIndex, position } = body.geometry.attributes;
  const boots = ["foot_l", "foot_r"].map((bone) =>
    Array.from({ length: position.count }, (_, i) => i).filter(
      (i) => BONES[skinIndex.getX(i)] === bone,
    ),
  );
  const v = new Vector3();
  function sample(params: Partial<Stride>, inspect = false) {
    const s = { ...stride, official, ...params };
    rig.apply(skating(s).body);
    root.rotation.y = s.yaw;
    root.updateMatrixWorld(true);
    return boots.map((boot) => {
      let gap = Infinity;
      const contact: number[] = [];
      for (const i of boot) {
        // Rink coordinates are in feet. Return the height in metres.
        const y = body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld).y * 0.3048;
        gap = Math.min(gap, y);
        if (inspect && Math.abs(y) < 0.00001) contact.push(i);
      }
      if (inspect) {
        const widths = contact.map((i) => position.getX(i));
        const depths = contact.map((i) => position.getZ(i));
        expect(Math.max(...widths) - Math.min(...widths)).toBeCloseTo(0.003, 5);
        expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(0.05);
      }
      return gap;
    });
  }
  function dispose() {
    body.geometry.dispose();
    body.material.dispose();
    rig.skeleton.dispose();
  }
  return { sample, dispose };
}

for (const near of [false, true]) {
  it(`keeps both edges of each ${near ? "near" : "rink"} skate on the ice at rest`, () => {
    const boots = fit(near, false);
    const gaps = boots.sample({ pace: 0, yaw: 1.3 }, true);
    for (const gap of gaps) expect(gap).toBeCloseTo(0, 6);
    boots.dispose();
  });
}

it.each([false, true])("keeps support through turns and recovery, official %s", (official) => {
  const boots = fit(false, official, official ? 74 : 67);
  for (const edge of [-1, 0, 1]) {
    for (const backward of [0, 0.5, 1]) {
      const peak = [0, 0];
      for (let n = 0; n < 48; n++) {
        const t = (n * Math.PI) / 24;
        const gaps = boots.sample({ t, edge, backward, yaw: t + 0.9 });
        expect(Math.min(...gaps)).toBeCloseTo(0, 6);
        for (const [i, gap] of gaps.entries()) peak[i] = Math.max(peak[i], gap);
      }
      for (const gap of peak) {
        if (backward === 0) expect(gap).toBeGreaterThan(0.075);
        if (backward === 1) expect(gap).toBeLessThan(0.02);
      }
    }
  }
  boots.dispose();
});

it("plants both boots for a draw, tussle or official release even during recovery", () => {
  const boots = fit(false, false);
  const crew = fit(false, true);
  for (const t of [Math.PI / 2, (3 * Math.PI) / 2]) {
    for (const weight of [0.3, 0.7, 1]) {
      const gaps = boots.sample({ t, faceoff: { weight, depth: 0.61 } });
      expect(Math.min(...gaps)).toBeCloseTo(0, 6);
      if (weight === 1) expect(Math.max(...gaps)).toBeCloseTo(0, 6);
    }
    for (const gap of boots.sample({ t, fight: 1 })) expect(gap).toBeCloseTo(0, 6);
    const drop = {
      official: 40,
      ready: 1,
      recoil: 0,
      wrist: [-0.1, 1.12, 0.6] as const,
      fall: 0,
      x: 0,
      z: 0,
      height: 3.45,
    };
    for (const gap of crew.sample({ t, drop })) expect(gap).toBeCloseTo(0, 6);
  }
  boots.dispose();
  crew.dispose();
});

it("alternates the recovering left and right runner during a sustained glide", () => {
  const boots = fit(false, false);
  const g = start(team, visitor, "runner");
  while (g.phase === "faceoff") step(g);
  const f = frame(g);
  const actor = { ...f.players[0], x: 0, y: 0, vx: 18, vy: 0, action: "glide" };
  Object.assign(f.puck, { x: 60, y: 0 });
  const motion = strideState(actor.i);
  const lifts: number[] = [];
  for (let n = 0; n <= 120; n++) {
    actor.x = (actor.vx * n) / 60;
    orient(motion, actor, f, 1 / 60, n === 0);
    const gaps = boots.sample({ ...motion, t: motion.gait, pace: motion.speed / 21 });
    expect(Math.min(...gaps)).toBeCloseTo(0, 6);
    for (const [i, gap] of gaps.entries()) if (gap > 0.05 && lifts.at(-1) !== i) lifts.push(i);
  }
  expect(lifts.length).toBeGreaterThanOrEqual(4);
  boots.dispose();
});
