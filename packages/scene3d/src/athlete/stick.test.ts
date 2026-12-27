import { expect, it } from "vitest";
import { Color, Ray, Vector3, type BufferGeometry } from "three";
import { makeLeague } from "@blipit/league";
import { skating } from "../skate";
import type { Read } from "./goalie";
import { shaft } from "./stick";

const [team] = makeLeague();

// A line through the heel must hit the blade on both sides of the
// paddle's terminal ring. A bounding box misses the rounded shoulders.
function insideHeel(v: Vector3, geometry: BufferGeometry) {
  const a = geometry.attributes.position,
    indices = geometry.index!.array;
  const ray = new Ray(),
    p = new Vector3(),
    q = new Vector3(),
    r = new Vector3();
  const hit = new Vector3();
  return [1, -1].every((sign) => {
    ray.origin.copy(v);
    ray.direction.set(sign, 0, 0);
    for (let i = 0; i < indices.length; i += 3) {
      p.fromBufferAttribute(a, indices[i]);
      q.fromBufferAttribute(a, indices[i + 1]);
      r.fromBufferAttribute(a, indices[i + 2]);
      if (ray.intersectTriangle(p, q, r, false, hit)) return true;
    }
    return false;
  });
}

for (const hand of ["R", "L"] as const) {
  it(`keeps the ${hand}-catch keeper blade above the ice and the paddle inside the heel`, () => {
    const tape = "#172651";
    const { group, blade, poseGrip } = shaft({ ...team.players[18], hand, tape }, true);
    const { position, color } = group.geometry.attributes;
    const up = new Vector3(0, 1, 0),
      towards = new Vector3(),
      v = new Vector3();
    blade.rotation.y = hand === "L" ? 1.406 : -1.406;
    blade.geometry.computeBoundingBox();
    let lifted = false;
    for (const piece of ["stick", "pad", "glove", "blocker"] as const) {
      for (const drop of [0, 0.6, 1]) {
        const high = piece === "glove" || piece === "blocker";
        const x =
          (hand === "L" ? 1 : -1) * (piece === "blocker" ? -0.58 : piece === "stick" ? 0 : 0.58);
        const save: Read = {
          piece,
          x,
          y: high ? 1.02 : 0.12,
          drop,
          drive: 1,
          front: 0,
          contact: 1,
          cover: 0,
        };
        const { crown, toe } = skating({
          hand,
          t: 0,
          pace: 0,
          edge: 0,
          yaw: 0,
          aim: 0,
          swing: 0,
          check: 0,
          goalie: true,
          official: false,
          butterfly: drop,
          save,
        });
        const clearance = toe[1] + blade.geometry.boundingBox!.min.y;
        expect(clearance).toBeGreaterThanOrEqual(0);
        if (!high) expect(clearance).toBeLessThan(0.001);
        if (piece === "blocker" && clearance > 0.02) lifted = true;

        // Use the real articulated endpoints and the same local matrices as kit.ts.
        group.position.fromArray(crown);
        blade.position.fromArray(toe);
        group.scale.y = towards.subVectors(blade.position, group.position).length();
        group.quaternion.setFromUnitVectors(up, towards.normalize());
        poseGrip!(towards);
        group.updateMatrix();
        blade.updateMatrix();
        const relative = blade.matrix.clone().invert().multiply(group.matrix);
        let ends = 0;
        for (let i = 0; i < position.count; i++) {
          v.fromBufferAttribute(position, i);
          if (v.y < 1) continue;
          ends++;
          expect(new Color().fromBufferAttribute(color, i).getHexString()).toBe(tape.slice(1));
          expect(insideHeel(v.applyMatrix4(relative), blade.geometry)).toBe(true);
        }
        expect(ends).toBeGreaterThan(2);
      }
    }
    expect(lifted).toBe(true);
  });
}
