// Adapted from Legends renderer/characters/rig.ts. Clothing attaches to the primary bones.
// Specialized hands can be layered on a wrist without requiring extra finger joints.
import {
  Bone,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  MeshPhongMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  type ColorRepresentation,
  type Texture,
} from "three";
import { BONES, type BoneName, type BodyPose } from "./types";
import { REST_SKELETON, boneOffset } from "./skeleton";
import { solvePose } from "./solver";

export class CharacterRig {
  readonly skeleton: Skeleton;
  readonly root: Bone;
  readonly joints = new Map<BoneName, Bone>();
  constructor() {
    const bones = BONES.map((name) => {
      const joint = new Bone();
      joint.name = name;
      this.joints.set(name, joint);
      return joint;
    });
    for (const name of BONES) {
      const bone = this.bone(name);
      const parent = REST_SKELETON.bones[name].parent;
      bone.position.fromArray(boneOffset(REST_SKELETON, name));
      if (parent) this.bone(parent).add(bone);
    }
    this.root = this.bone("pelvis");
    this.root.updateMatrixWorld(true);
    this.skeleton = new Skeleton(bones);
  }
  bone(name: BoneName) {
    return this.joints.get(name)!;
  }
  apply(body: BodyPose) {
    const solved = solvePose(body, REST_SKELETON);
    this.root.position.fromArray(solved.pelvisPosition);
    for (const name of BONES) this.bone(name).quaternion.fromArray(solved.rotations[name]);
  }
}

/** Batch an outfit into a single draw. Pieces are in bind coordinates and can blend across a joint. */
export class Wardrobe {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private color: number[] = [];
  private skin: number[] = [];
  private weights: number[] = [];
  private indices: number[] = [];
  /** Mark the start of an optional, removable layer within this draw. */
  get indexCount() {
    return this.indices.length;
  }
  add(
    geometry: BufferGeometry,
    bone: BoneName,
    paint: ColorRepresentation,
    options?: {
      uv?: (x: number, y: number, z: number) => [number, number];
      pair?: BoneName;
      weight?: (x: number, y: number, z: number) => number;
      /** Use UVs supplied by a garment cut, rather than treating a primitive as unprinted. */
      mapped?: boolean;
    },
  ) {
    const { position, normal, skinIndex, skinWeight, color, uv } = geometry.attributes,
      tint = new Color(paint);
    const offset = this.position.length / 3;
    const first = BONES.indexOf(bone),
      second = BONES.indexOf(options?.pair ?? bone);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      this.position.push(x, y, z);
      this.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      if (color)
        this.color.push(tint.r * color.getX(i), tint.g * color.getY(i), tint.b * color.getZ(i));
      else this.color.push(tint.r, tint.g, tint.b);
      if (options?.uv) this.uv.push(...options.uv(x, y, z));
      else if (options?.mapped && uv) this.uv.push(uv.getX(i), uv.getY(i));
      else this.uv.push(0.01, 0.01);
      if (skinIndex && skinWeight) {
        for (let k = 0; k < 4; k++) {
          this.skin.push(skinIndex.getComponent(i, k));
          this.weights.push(skinWeight.getComponent(i, k));
        }
      } else {
        this.skin.push(first, second, 0, 0);
        const weight = options?.weight?.(x, y, z) ?? 0;
        this.weights.push(1 - weight, weight, 0, 0);
      }
    }
    if (geometry.index) for (const n of geometry.index.array) this.indices.push(n + offset);
    else for (let n = 0; n < position.count; n++) this.indices.push(n + offset);
    geometry.dispose();
  }
  dress(avatar: CharacterRig, map?: Texture) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.color, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute("skinIndex", new Uint16BufferAttribute(this.skin, 4));
    geometry.setAttribute("skinWeight", new Float32BufferAttribute(this.weights, 4));
    geometry.setIndex(this.indices);
    const material = new MeshPhongMaterial({
      map: map ?? null,
      vertexColors: true,
      shininess: 16,
      specular: 0x10141b,
    });
    const body = new SkinnedMesh(geometry, material);
    body.frustumCulled = false;
    body.add(avatar.root);
    body.bind(avatar.skeleton, new Matrix4());
    return body;
  }
}
