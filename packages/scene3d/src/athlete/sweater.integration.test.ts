import { expect, it } from "vitest";
import { Box3, Ray, Triangle, Vector3 } from "three";
import { CharacterRig, Wardrobe } from "@blipit/sports-core/stage";
import { makeTeam } from "@blipit/league";
import { uniform } from "./cloth";
import { skating } from "../skate";
import { portraitGrip } from "./portraitGrip";

// Only compare overlapping triangle bounds. A bent knee in front of the
// sweater is legitimate, but neither surface should pierce the other.
function checkCoverage(points: Vector3[], index: ArrayLike<number>, split: number, pose: string) {
  const shorts: Triangle[] = [],
    shirt: Triangle[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const tri = new Triangle(points[index[i]], points[index[i + 1]], points[index[i + 2]]);
    (index[i] < split ? shorts : shirt).push(tri);
  }
  expect(shorts.length).toBeGreaterThan(100);
  expect(shirt.length).toBeGreaterThan(100);
  const bounds = (t: Triangle) => new Box3().setFromPoints([t.a, t.b, t.c]);
  const pads = shorts.map(bounds);
  const ray = new Ray(),
    hit = new Vector3();
  function pierces(start: Vector3, end: Vector3, face: Triangle) {
    ray.origin.copy(start);
    const length = ray.direction.subVectors(end, start).length();
    ray.direction.normalize();
    return (
      ray.intersectTriangle(face.a, face.b, face.c, false, hit) && hit.distanceTo(start) <= length
    );
  }
  const crosses = (a: Triangle, b: Triangle) =>
    pierces(a.a, a.b, b) || pierces(a.b, a.c, b) || pierces(a.c, a.a, b);

  for (const panel of shirt) {
    const box = bounds(panel);
    for (let i = 0; i < pads.length; i++) {
      if (!box.intersectsBox(pads[i])) continue;

      if (crosses(panel, shorts[i]) || crosses(shorts[i], panel))
        throw new Error(`Sweater intersects pad at ${hit.toArray()} in ${pose}`);
    }
  }
}

const team = makeTeam("sweater");
for (const near of [true, false])
  for (const goalie of [false, true]) {
    it(`covers both hip pads on a moving ${goalie ? "keeper" : "skater"} at ${near ? "portrait" : "rink"} detail`, () => {
      for (const build of [-0.84, 0.84]) {
        const w = new Wardrobe(),
          rig = new CharacterRig(),
          p = team.players[goalie ? 18 : 0];
        const add = w.add.bind(w);
        let pants = 0;
        w.add = (g, bone, color, options) => {
          if (bone === "pelvis" || (bone === "spine_03" && options?.mapped)) {
            add(g, bone, color, options);
            if (bone === "pelvis") pants = g.attributes.position.count;
          } else g.dispose();
        };
        uniform({
          w,
          p,
          team,
          near,
          base: team.home,
          trim: team.secondary,
          accent: "#fff",
          trousers: "#142038",
          goalie,
          official: false,
          line: false,
          build,
          muscle: build > 0 ? 0.9 : -0.3,
        });
        const body = w.dress(rig);
        const index = body.geometry.index!.array;
        const { position } = body.geometry.attributes;
        const pts = Array.from({ length: position.count }, () => new Vector3());
        for (const frame of [0, 1, 2]) {
          const { body: stride } = skating({
            t: frame,
            pace: frame ? 0.82 : 0,
            aim: 0,
            yaw: 0,
            hand: p.hand,
            edge: 0,
            swing: frame === 1 ? 1 : 0,
            goalie,
            official: false,
            butterfly: goalie && frame === 2 ? 1 : 0,
            check: 0,
            pose: !frame,
          });
          rig.apply(!frame && !goalie ? portraitGrip(p.hand, stride).body : stride);
          body.updateMatrixWorld(true);
          body.skeleton.update();
          const inverse = rig.root.matrixWorld.clone().invert();
          pts.forEach((point, i) =>
            body
              .applyBoneTransform(i, point.fromBufferAttribute(position, i))
              .applyMatrix4(inverse),
          );
          checkCoverage(pts, index, pants, `build ${build} pose ${frame}`);
        }
        body.geometry.dispose();
        body.material.dispose();
      }
    });
  }
