import { expect, it } from "vitest";
import { Color, Group, Ray, Vector3 } from "three";
import { makeLeague } from "@blipit/league";
import { BONES, CharacterRig, Wardrobe } from "@blipit/sports-core/stage";
import { skating, type Stride } from "../skate";
import { skaterGloves } from "./skaterGlove";

const [team] = makeLeague("glove-fit");
const custom = "#dc8422";

function fitting(hand: "L" | "R", near: boolean) {
  const w = new Wardrobe();
  const rig = new CharacterRig();
  const gloves = skaterGloves({
    w,
    team,
    near,
    p: { ...team.players[0], hand, gloves: custom },
    base: team.home,
    trim: team.secondary,
    accent: "#ffffff",
    trousers: "#000000",
    goalie: false,
    official: false,
    line: false,
    build: 0,
    muscle: 0,
  });
  const body = w.dress(rig);
  gloves.bind(body);
  const { position, skinIndex } = body.geometry.attributes;
  const vertices = Array.from({ length: position.count }, () => new Vector3());
  function move(changes: Partial<Stride>, equipment?: Group) {
    const {
      body: pose,
      crown,
      toe,
      grip,
    } = skating({
      hand,
      t: 0.35,
      pace: 0.82,
      aim: 0,
      yaw: 0,
      edge: 0,
      swing: 0,
      check: 0,
      goalie: false,
      official: false,
      butterfly: 0,
      ...changes,
    });
    rig.apply(pose);
    gloves.pose(body, crown, toe, grip, !!changes.seated, equipment);
    body.updateMatrixWorld(true);
    body.skeleton.update();
    vertices.forEach((v, i) => body.applyBoneTransform(i, v.fromBufferAttribute(position, i)));
    return { crown: new Vector3(...crown), toe: new Vector3(...toe) };
  }
  return { move, body, gloves, vertices, left: (i: number) => skinIndex.getX(i) === BONES.length };
}

for (const hand of ["L", "R"] as const)
  it(`keeps both ${hand}-shot thumbs towards the blade during play`, () => {
    const { move, body } = fitting(hand, false);
    const side = hand === "L" ? 1 : -1;
    for (const action of [
      { pace: 0 },
      { t: 2.1, edge: 0.45 },
      { blade: [0.34 * side, 0.039, 0.74] as const },
      { faceoff: { weight: 1, depth: 0.61 } },
      { swing: 0.35 },
      { swing: 1 },
    ]) {
      const { crown, toe } = move(action);
      const shaft = toe.clone().sub(crown).normalize();
      for (const [id, sign] of [
        ["l", 1],
        ["r", -1],
      ] as const) {
        const glove = body.skeleton.getBoneByName("hand_" + id + "_glove")!;
        const thumb = new Vector3(sign, 0, 0).applyQuaternion(glove.quaternion);
        expect(thumb.dot(shaft)).toBeCloseTo(1, 5);
        const radius = glove.position.clone().sub(crown).cross(shaft).length();
        expect(radius).toBeLessThan(0.0001);
        const fingers = new Vector3(0, 1, 0).applyQuaternion(glove.quaternion);
        expect(fingers.z).toBeGreaterThan(0);
      }
    }
  });

for (const near of [false, true])
  for (const hand of ["L", "R"] as const)
    it(`keeps an open shaft channel in each ${hand}-shot ${near ? "editor" : "rink"} glove`, () => {
      const { move, body, vertices, left } = fitting(hand, near);
      const index = body.geometry.index!.array;
      for (const action of [
        { pose: true, pace: 0 },
        { swing: 1 },
        { blade: [-0.5, 0.04, 0.94] as const },
        { blade: [1, 0.04, 1] as const },
        { edge: 0.46, t: 2 },
      ]) {
        const { crown, toe } = move(action);
        const direction = toe.sub(crown).normalize();
        const line = new Ray(crown.clone().addScaledVector(direction, -0.26), direction);
        const hit = new Vector3();
        let intersections = 0;
        for (let i = 0; i < index.length; i += 3) {
          if (
            line.intersectTriangle(
              vertices[index[i]],
              vertices[index[i + 1]],
              vertices[index[i + 2]],
              false,
              hit,
            )
          )
            intersections++;
        }
        // Testing the triangles catches solid palms even when every vertex
        // appears to clear the shaft. The inner leather should just touch it.
        expect(intersections).toBe(0);
        for (const side of [true, false]) {
          const cloud = vertices.filter((_, i) => left(i) === side);
          const clearance = Math.min(...cloud.map((v) => line.distanceToPoint(v)));
          expect(clearance).toBeGreaterThan(0.013);
          expect(clearance).toBeLessThan(0.019);
          const along = cloud.map((v) => direction.dot(v.clone().sub(crown)));
          if (side === (hand === "L")) expect(Math.min(...along)).toBeGreaterThan(0.085);
          else expect(Math.min(...along)).toBeLessThan(0);
        }
      }
      const { color } = body.geometry.attributes;
      const paint = new Color(custom);
      const sample = new Color();
      expect(
        vertices.some((_, i) => sample.fromBufferAttribute(color, i).getHex() === paint.getHex()),
      ).toBe(true);
    });

it("drops the same pair onto the ice and brings them back for bench and live shifts", () => {
  const { move, vertices } = fitting("L", false);
  const equipment = new Group();
  move({ fight: 0.2 }, equipment);
  const down = vertices.map((v) => v.clone());
  const low = Math.min(...down.map((v) => v.y));
  expect(low).toBeGreaterThanOrEqual(0);
  expect(low).toBeLessThan(0.005);
  equipment.rotation.y = 0.52;
  equipment.position.set(0.12, 0, -0.06);
  move({ fight: 0.76 }, equipment);
  const drift = down.map((v, i) =>
    v.applyQuaternion(equipment.quaternion).add(equipment.position).distanceTo(vertices[i]),
  );
  expect(Math.max(...drift)).toBeLessThan(0.00001);
  move({ seated: true, pace: 0 });
  expect(Math.min(...vertices.map((v) => v.y))).toBeGreaterThan(0.55);
  move({ pace: 0, pose: true });
  expect(Math.min(...vertices.map((v) => v.y))).toBeGreaterThan(0.7);
});

for (const hand of ["L", "R"] as const)
  it(`releases the ${hand} guide glove and rejoins without losing the knob through a stride`, () => {
    const { move, body } = fitting(hand, false);
    const upper = body.skeleton.getBoneByName(hand === "L" ? "hand_r_glove" : "hand_l_glove")!;
    const lower = body.skeleton.getBoneByName(hand === "L" ? "hand_l_glove" : "hand_r_glove")!;
    const previous = new Vector3();
    const previousOrientation = lower.quaternion.clone();
    const swing: number[] = [];
    for (let i = 0; i <= 48; i++) {
      const loose = Math.min(i / 12, 1, (48 - i) / 12);
      const { crown, toe } = move({ t: (Math.PI * i) / 24, support: { loose, reach: 0, lane: 0 } });
      const shaft = toe.clone().sub(crown).normalize();
      expect(upper.position.distanceTo(crown.clone().addScaledVector(shaft, 0.036))).toBeLessThan(
        0.001,
      );
      const gap = lower.position.clone().sub(crown).cross(shaft).length();
      if (loose === 1) {
        expect(gap).toBeGreaterThan(0.23);
        // The free arm pumps with the palm facing the ribs. A downward
        // thumb and an outward palm require an inverted wrist.
        const outward = hand === "L" ? 1 : -1;
        const back = new Vector3(0, 0, 1).applyQuaternion(lower.quaternion);
        expect(outward * back.x).toBeGreaterThan(0.45);
        const thumb = new Vector3(outward, 0, 0).applyQuaternion(lower.quaternion);
        expect(Math.max(thumb.y, thumb.z)).toBeGreaterThan(0.4);
        swing.push(lower.position.z);
      }
      if (!loose) expect(gap).toBeLessThan(0.001);
      if (i) expect(previous.distanceTo(lower.position)).toBeLessThan(0.12);
      if (i) expect(previousOrientation.angleTo(lower.quaternion)).toBeLessThan(0.65);
      previousOrientation.copy(lower.quaternion);
      previous.copy(lower.position);
    }
    expect(Math.max(...swing) - Math.min(...swing)).toBeGreaterThan(0.27);
  });

for (const hand of ["L", "R"] as const)
  it("opens the " + hand + " guide fingers to let the shaft out and closes them on return", () => {
    const { move, vertices, left, body } = fitting(hand, false);
    const guide = body.skeleton.getBoneByName(hand === "L" ? "hand_l_glove" : "hand_r_glove")!;
    // Measure the finger pads in the palm frame, independently of the arm swing.
    const reach = (loose: number) => {
      move({ support: { loose, reach: 0, lane: 0 } });
      const inverse = guide.matrixWorld.clone().invert();
      return Math.max(
        ...vertices
          .filter((_, i) => left(i) === (hand === "L"))
          .map((v) => v.clone().applyMatrix4(inverse).y),
      );
    };
    const closed = reach(0);
    expect(closed).toBeLessThan(0.07);
    expect(reach(0.3)).toBeGreaterThan(closed + 0.03);
    expect(reach(1)).toBeGreaterThan(closed + 0.02);
    expect(reach(0)).toBeCloseTo(closed, 5);
  });

for (const hand of ["L", "R"] as const)
  it(
    "keeps the narrow handle edge registered to the " +
      hand +
      " steering glove through a crossover",
    () => {
      const { move, body, gloves } = fitting(hand, false);
      const handle = new Group();
      const top = body.skeleton.getBoneByName(hand === "L" ? "hand_r_glove" : "hand_l_glove")!;
      for (const x of [-0.42, -0.18, 0.02, 0.18, 0.42]) {
        const { crown, toe } = move({ blade: [x, 0.039, 0.39] });
        const axis = toe.sub(crown).normalize();
        gloves.alignHandle(handle, axis);
        const edge = new Vector3(0, 0, 1).applyQuaternion(handle.quaternion);
        const back = new Vector3(0, 0, 1).applyQuaternion(top.quaternion);
        expect(edge.dot(back)).toBeCloseTo(1, 5);
        expect(new Vector3(0, 1, 0).applyQuaternion(handle.quaternion).dot(axis)).toBeCloseTo(1, 5);
      }
    },
  );
