import { BufferGeometry, Float32BufferAttribute, Matrix4, SkinnedMesh, Vector3 } from "three";
import { expect, it } from "vitest";
import { foldBinding } from "./gloveFold";

it("wraps both wings toward the catching pocket without folding the wrist, web centre or blocker", () => {
  const hand = new Matrix4().makeRotationY(1.3).setPosition(0.4, 1.2, -0.2);
  const inv = hand.clone().invert();
  // local metres, including an unrelated vertex at the tip of the other glove
  const points = [
    [-0.12, 0.2, -0.039],
    [0.12, 0.19, -0.039],
    [0, 0.18, -0.055],
    [0.11, -0.09, 0],
    [0.12, 0.19, -0.039],
  ];
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(points.flat(), 3));
  g.setAttribute(
    "normal",
    new Float32BufferAttribute(
      points.flatMap(() => [0, 0, -1]),
      3,
    ),
  );
  g.setIndex([4, 4, 4, 0, 1, 2, 1, 3, 2]);
  g.applyMatrix4(hand);
  const mesh = new SkinnedMesh(g);
  const close = foldBinding(3, 9, hand)(mesh);
  const vertex = (i: number) =>
    new Vector3()
      .fromBufferAttribute(g.attributes.position, i)
      .addScaledVector(
        new Vector3().fromBufferAttribute(g.morphAttributes.position![0], i),
        mesh.morphTargetInfluences![0],
      )
      .applyMatrix4(inv);
  close(1.5);
  expect(mesh.morphTargetInfluences).toEqual([1]);
  for (const i of [0, 1]) {
    expect(vertex(i).z).toBeLessThan(-0.097);
    expect(Math.abs(vertex(i).x)).toBeLessThan(0.103);
    const n = new Vector3()
      .fromBufferAttribute(g.attributes.normal, i)
      .add(new Vector3().fromBufferAttribute(g.morphAttributes.normal![0], i));
    expect(n.length()).toBeCloseTo(1, 5);
  }
  for (const i of [2, 3, 4])
    expect(vertex(i).distanceTo(new Vector3().fromArray(points[i]))).toBeLessThan(1e-6);
  close(0.5);
  expect(vertex(0).z).toBeCloseTo(-0.039 - 0.06 * Math.sin(0.78), 5);
  close(-0.1);
  expect(mesh.morphTargetInfluences).toEqual([0]);
  points.forEach((p, i) =>
    expect(vertex(i).distanceTo(new Vector3().fromArray(p))).toBeLessThan(1e-6),
  );
});
