import { Float32BufferAttribute, Matrix4, Vector3, type SkinnedMesh } from "three";
import { smooth } from "./shape";

/** The padded thumb and finger rolls curl around the pocket. The centre
 * of the lacing stays recessed to receive the puck, and the cuff stays
 * rigidly aligned with the sleeve. Compute the folded shape once in the
 * hand's own coordinates. Only the weight changes during play. */
export function foldBinding(start: number, end: number, hand: Matrix4) {
  return (body: SkinnedMesh) => {
    const g = body.geometry;
    const indices = g.index!;
    const { position, normal } = g.attributes;
    const displacement = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
    const lighting = new Float32BufferAttribute(new Float32Array(position.count * 3), 3);
    const inverse = hand.clone().invert();
    const p = new Vector3(),
      origin = new Vector3(),
      n = new Vector3();
    const mask = new Set<number>();
    for (let i = start; i < end; i++) mask.add(indices.getX(i));
    for (const i of mask) {
      origin.fromBufferAttribute(position, i);
      p.copy(origin).applyMatrix4(inverse);
      const fold = smooth((p.y - 0.065) / 0.111) * smooth((Math.abs(p.x) - 0.024) / 0.074);
      if (!fold) continue;
      // Roll around the crease at the base of the web, not the arm joint.
      const angle = fold * (p.x > 0 ? 0.57 : -0.78);
      const u = Math.cos(angle),
        v = Math.sin(angle);
      const z = p.z + 0.039;
      p.set(u * p.x + v * z, p.y, -v * p.x + u * z - 0.039)
        .applyMatrix4(hand)
        .sub(origin);
      displacement.setXYZ(i, p.x, p.y, p.z);
      origin.fromBufferAttribute(normal, i);
      n.copy(origin).transformDirection(inverse);
      n.set(u * n.x + v * n.z, n.y, -v * n.x + u * n.z)
        .transformDirection(hand)
        .sub(origin);
      lighting.setXYZ(i, n.x, n.y, n.z);
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [displacement];
    g.morphAttributes.normal = [lighting];
    body.updateMorphTargets();
    return (close: number) => {
      body.morphTargetInfluences![0] = Math.max(0, Math.min(1, close));
    };
  };
}
