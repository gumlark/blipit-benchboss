import { expect, it } from "vitest";
import { Ray, Vector3 } from "three";
import { CharacterRig, Wardrobe } from "@blipit/sports-core/stage";
import { makeTeam } from "@blipit/league";
import { uniform } from "./cloth";
import { skating } from "../skate";
import { portraitGrip } from "./portraitGrip";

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
          // Check the actual cloth surface against the pants. A bent knee
          // can legitimately be closer to a camera than the hem without clipping.
          const ray = new Ray(),
            hit = new Vector3();
          let crossings = 0,
            checked = 0;
          for (let k = 0; k < index.length; k += 3) {
            if (index[k] < pants) continue;
            for (let j = 0; j < 3; j++) {
              const start = pts[index[k + j]],
                end = pts[index[k + ((j + 1) % 3)]];
              if (Math.min(start.y, end.y) > 0.22) continue;
              ray.origin.copy(start);
              const length = ray.direction.subVectors(end, start).length();
              ray.direction.normalize();
              checked++;
              for (let m = 0; m < index.length && index[m] < pants; m += 3) {
                const a = pts[index[m]],
                  b = pts[index[m + 1]],
                  c = pts[index[m + 2]];
                if (
                  Math.max(a.y, b.y, c.y) < Math.min(start.y, end.y) ||
                  Math.min(a.y, b.y, c.y) > Math.max(start.y, end.y)
                )
                  continue;
                if (ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(start) <= length) {
                  crossings++;
                  break;
                }
              }
            }
          }
          expect(crossings, `build ${build} pose ${frame}`).toBe(0);
          expect(checked).toBeGreaterThan(100);
        }
        body.geometry.dispose();
        body.material.dispose();
      }
    });
  }
