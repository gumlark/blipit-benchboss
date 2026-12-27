import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { fitNeck } from "./kit";
import { hair } from "./athlete/hair";
import { reserveHead } from "./athlete/reserve";
import { faces } from "./athlete/faces";
import { Line3, Vector3 } from "three";
import { BONES, CharacterRig, Wardrobe, jointsOf } from "@blipit/sports-core/stage";
import { makeLeague } from "@blipit/league";
import { skating, type Stride } from "./skate";
import { uniform, hands } from "./athlete/cloth";
import { gloves } from "./athlete/gloves";
import { skaterGloves } from "./athlete/skaterGlove";
import { legs } from "./athlete/skates";
import { shaft } from "./athlete/stick";
import type { Suit } from "./athlete/shape";

const [team] = makeLeague("wardrobe");
function fit(near: boolean, goalie = false, official = false, build = 0, muscle = 0) {
  const p = team.players[goalie ? 18 : 0];
  const w = new Wardrobe();
  const suit: Suit = {
    w,
    p,
    team,
    base: team.home,
    trim: team.secondary,
    accent: "#fdfefd",
    trousers: "#112137",
    official,
    line: false,
    goalie,
    near,
    build,
    muscle,
  };
  uniform(suit);
  hair(suit);
  legs(suit);
  if (goalie) gloves(suit);
  const grips = !goalie && !official ? skaterGloves(suit) : undefined;
  if (!goalie) hands(suit);
  const rig = new CharacterRig();
  const body = w.dress(rig);
  grips?.bind(body);
  return { rig, body, grips };
}
const stride: Stride = {
  t: 0,
  pace: 0.82,
  edge: 0,
  aim: 0.1,
  yaw: 0,
  hand: "L",
  swing: 0,
  goalie: false,
  official: false,
  check: 0,
  butterfly: 0,
};
for (const near of [false, true])
  for (const role of ["wing", "goalie", "official"]) {
    it(
      "skins the full " + (near ? "near" : "rink") + " " + role + " uniform through loaded joints",
      () => {
        const goalie = role === "goalie",
          official = role === "official";
        const { rig, body, grips } = fit(near, goalie, official);
        expect(body.skeleton.bones).toHaveLength(BONES.length + (grips ? 4 : 0));
        const g = body.geometry;
        const { position, skinWeight, skinIndex } = g.attributes;
        let invalid = 0,
          blended = 0;
        for (const a of Object.values(g.attributes)) {
          expect(a.count).toBe(position.count);
          expect(a.array.every(Number.isFinite)).toBe(true);
        }
        for (let j = 0; j < position.count; j++) {
          let sum = 0;
          for (let k = 0; k < 4; k++) {
            const slot = skinIndex.getComponent(j, k);
            if (slot < 0 || slot >= body.skeleton.bones.length || !Number.isInteger(slot))
              invalid++;
            sum += skinWeight.getComponent(j, k);
          }
          if (Math.abs(sum - 1) > 1e-5) invalid++;
          if (skinWeight.getW(j) > 0.01) blended++;
        }
        expect(invalid).toBe(0);
        expect(blended).toBeGreaterThan(10);
        expect(g.index!.array.every((i) => i < position.count)).toBe(true);
        expect(g.index!.count / 3).toBeLessThan(near ? 17000 : 11500);
        for (const action of [
          { swing: 1 },
          { butterfly: goalie ? 1 : 0 },
          { pose: true, pace: 0 },
          { seated: true, pace: 0 },
        ]) {
          const {
            body: pose,
            crown,
            toe,
            grip,
          } = skating({ ...stride, goalie, official, ...action });
          rig.apply(pose);
          grips?.pose(body, crown, toe, grip, !!action.seated);
          body.updateMatrixWorld(true);
          body.skeleton.update();
          let low = Infinity,
            high = -Infinity,
            spread = 0;
          const p = new Vector3();
          for (let i = 0; i < position.count; i++) {
            body.applyBoneTransform(i, p.fromBufferAttribute(position, i));
            low = Math.min(low, p.y);
            high = Math.max(high, p.y);
            spread = Math.max(spread, Math.abs(p.x), Math.abs(p.z));
          }
          expect(high).toBeLessThan(2.2);
          expect(low).toBeGreaterThan(-0.15);
          expect(spread).toBeLessThan(1.5);
        }
        body.geometry.dispose();
        body.material.dispose();
        body.skeleton.dispose();
      },
    );
  }
it("keeps both palms on the shaft through skating, carrying and a full swing", () => {
  const distances: number[] = [];
  for (const hand of ["L", "R"] as const)
    for (const pose of [false, true])
      for (const pace of pose ? [0] : [0, 0.5, 0.9])
        for (const swing of pose ? [0] : [0, 0.5, 1])
          for (const blade of pose || swing > 0
            ? [undefined]
            : [
                undefined,
                [0.22, 0.04, 0.53] as const,
                [-0.27, 0.04, 0.6] as const,
                [0, 0.04, 1.13] as const,
              ])
            for (const t of [0, 2, 4])
              for (const edge of pose ? [0] : [-0.4, 0, 0.4]) {
                const { body, crown, toe, grip } = skating({
                  ...stride,
                  hand,
                  pose,
                  pace,
                  swing,
                  blade,
                  t,
                  edge,
                });
                const joints = jointsOf(body);
                const stick = new Line3(new Vector3(...crown), new Vector3(...toe));
                for (const side of ["l", "r"] as const) {
                  const wrist = new Vector3(...joints[side === "l" ? "hand_l" : "hand_r"]);
                  const palm = stick.closestPointToPoint(wrist, true, new Vector3());
                  // Measure both clearance and slip along the shaft from
                  // the solved skeleton, independent of the wrist target.
                  const lower = (side === "l") === (hand === "L");
                  const length = stick.distance();
                  const station = (lower ? grip.lower : grip.upper) * length;
                  distances.push(
                    Math.hypot(
                      wrist.distanceTo(palm) - 0.086,
                      palm.distanceTo(stick.start) - station,
                    ),
                  );
                }
              }
  expect(distances).toHaveLength(660);
  expect(Math.max(...distances)).toBeLessThan(0.052);
  expect(distances.reduce((a, b) => a + b) / distances.length).toBeLessThan(0.009);
});
it("keeps a coast, reverse C-cut, seated rest and a goalie catch mechanically distinct", () => {
  const forward = skating(stride).body;
  const reverse = skating({ ...stride, backward: 1 }).body;
  expect(reverse.footL[2]).toBeGreaterThan(forward.footL[2]);
  const idle = skating({ ...stride, drive: 0 }).body;
  expect(idle.footL[0]).toBeLessThan(forward.footL[0]);
  const seat = skating({ ...stride, pose: true, seated: true, pace: 0 }).body;
  expect(seat.pelvis[1]).toBeCloseTo(0.54);
  expect(seat.footL[2]).toBeGreaterThan(0.3);
  const keeper = skating({ ...stride, goalie: true }).body;
  // The listed glove hand faces the shot. The opposite hand carries the blocker.
  expect(keeper.palmL[2]).toBeGreaterThan(0);
  expect(keeper.palmR[2]).toBeLessThan(0);
  const dropped = jointsOf(skating({ ...stride, goalie: true, butterfly: 1 }).body);
  expect(dropped.calf_l[1]).toBeLessThan(0.177);
  expect(dropped.calf_l[0]).toBeLessThan(dropped.foot_l[0] - 0.3);
});
it("uses the fitted strength morph independent of body mass and supports stick colors", () => {
  const slender = fit(false, false, false, -0.7, 0.1).body.geometry;
  const strong = fit(false, false, false, -0.7, 0.9).body.geometry;
  const a = slender.attributes.position,
    b = strong.attributes.position;
  // Side seams can add another projected copy of a vertex when the torso widens.
  expect(slender.index!.count).toBe(strong.index!.count);
  let moved = 0;
  for (let i = 0; i < slender.index!.count; i++)
    if (Math.abs(a.getX(slender.index!.getX(i)) - b.getX(strong.index!.getX(i))) > 0.001) moved++;
  expect(moved).toBeGreaterThan(80);
  const { group, blade } = shaft({ ...team.players[0], stick: "#ff0000", tape: "#112233" }, false);
  expect(group.geometry.attributes.color.getX(40)).toBe(1);
  expect(group.geometry.attributes.color.getY(40)).toBe(0);
  expect(blade.material.color.getHexString()).toBe("112233");
});

it("tucks all roster scans under both helmet levels and supplies a textured offline head", async () => {
  const bundled = reserveHead("#cc8844");
  expect(bundled.material.map!.image).toMatchObject({ width: 96, height: 96 });
  expect(bundled.geometry.attributes.position.count).toBeGreaterThan(500);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const [name] of faces) {
    const bytes = readFileSync(new URL("../../../public/people/" + name + ".glb", import.meta.url));
    const gltf = await loader.parseAsync(Uint8Array.from(bytes).buffer, "");
    for (const level of ["near", "mid"]) {
      const node = gltf.scene.getObjectByName(level) as import("three").Mesh;
      const raw = node.geometry.attributes.position;
      const points = new Float32Array(raw.count * 3);
      for (let i = 0; i < raw.count; i++) {
        points[i * 3] = raw.getX(i) * node.scale.x * 1.05;
        points[i * 3 + 1] = raw.getY(i) * node.scale.y * 1.05 - 0.08 - 0.022 - 1.676;
        points[i * 3 + 2] = (raw.getZ(i) * node.scale.z - 0.03) * 1.05 + 0.03 - 0.0499;
      }
      const { Float32BufferAttribute, BufferGeometry } = await import("three");
      const g = new BufferGeometry().setAttribute(
        "position",
        new Float32BufferAttribute(points, 3),
      );
      fitNeck(g);
      const a = g.attributes.position;
      let outside = 0;
      for (let i = 0; i < a.count; i++) {
        const y = a.getY(i);
        if (
          y > 0.15601 ||
          (y >= 0.048 &&
            Math.hypot(a.getX(i) / 0.101, (a.getZ(i) + 0.004) / 0.123, (y - 0.043) / 0.119) > 1.001)
        )
          outside++;
      }
      expect(outside, name + " " + level).toBe(0);
      g.dispose();
      node.geometry.dispose();
    }
  }
}, 25000);
