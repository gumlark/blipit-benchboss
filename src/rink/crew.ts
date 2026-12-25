import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  Object3D,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import peopleUrl from "./assets/people-near.glb?url";
import gearUrl from "./assets/equipment-near.glb?url";
import face1 from "./assets/faces/sports-male-01.glb?url";
import face2 from "./assets/faces/sports-male-02.glb?url";
import face3 from "./assets/faces/sports-male-03.glb?url";
import face4 from "./assets/faces/sports-male-04.glb?url";
import armUrl from "./assets/maps/arm.webp?url";
import armNormalUrl from "./assets/maps/arm-normal.webp?url";
import clothUrl from "./assets/maps/cloth.webp?url";
import clothNormalUrl from "./assets/maps/cloth-normal.webp?url";
import faceColor1 from "./assets/maps/faces/sports-male-01.webp?url";
import faceNormal1 from "./assets/maps/faces/sports-male-01-normal.webp?url";
import faceColor2 from "./assets/maps/faces/sports-male-02.webp?url";
import faceNormal2 from "./assets/maps/faces/sports-male-02-normal.webp?url";
import faceColor3 from "./assets/maps/faces/sports-male-03.webp?url";
import faceNormal3 from "./assets/maps/faces/sports-male-03-normal.webp?url";
import faceColor4 from "./assets/maps/faces/sports-male-04.webp?url";
import faceNormal4 from "./assets/maps/faces/sports-male-04-normal.webp?url";
import type { SkaterRole } from "./body";

/** The photographs stand about 0.93. Two of those is a skater. */
export const BODY_SCALE = 2;

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const textures = new TextureLoader();
const load = (url: string) => loader.loadAsync(url);

const photo = async (url: string, colored: boolean) => {
  const texture = await textures.loadAsync(url);
  texture.colorSpace = colored ? SRGBColorSpace : NoColorSpace;
  texture.anisotropy = 8;
  return texture;
};

type FaceShot = { color: Texture; normal: Texture };
type Maps = { skin: Texture; skinNormal: Texture; cloth: Texture; clothNormal: Texture; faces: FaceShot[] };
type Library = { people: GLTF; gear: GLTF; faces: GLTF[]; maps: Maps };

let library: Promise<Library> | null = null;
const books = () =>
  (library ??= (async () => {
    const [people, gear, faceA, faceB, faceC, faceD, skin, skinNormal, clothMap, clothNormal, ...shots] =
      await Promise.all([
        load(peopleUrl),
        load(gearUrl),
        load(face1),
        load(face2),
        load(face3),
        load(face4),
        photo(armUrl, true),
        photo(armNormalUrl, false),
        photo(clothUrl, true),
        photo(clothNormalUrl, false),
        photo(faceColor1, true),
        photo(faceNormal1, false),
        photo(faceColor2, true),
        photo(faceNormal2, false),
        photo(faceColor3, true),
        photo(faceNormal3, false),
        photo(faceColor4, true),
        photo(faceNormal4, false),
      ]);
    const faces: FaceShot[] = [0, 1, 2, 3].map((index) => ({
      color: shots[index * 2]!,
      normal: shots[index * 2 + 1]!,
    }));
    return {
      people,
      gear,
      faces: [faceA, faceB, faceC, faceD],
      maps: { skin, skinNormal, cloth: clothMap, clothNormal, faces },
    };
  })());

const find = (root: Object3D, name: string) => {
  let found: Object3D | undefined;
  root.traverse((node) => {
    if (node.name === name) found = node;
  });
  return found;
};

const cloth = (color: string, roughness: number, metalness = 0) =>
  new MeshStandardMaterial({ color: new Color(color), roughness, metalness });

const paint = (node: Object3D, material: MeshStandardMaterial, mirror: boolean) => {
  const worn = node.clone(true);
  const mat = mirror ? material.clone() : material;
  if (mirror) {
    worn.scale.x *= -1;
    if (mat.normalScale) mat.normalScale.x = -1;
  }
  worn.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.material = mat;
  });
  return worn;
};

/** One photographed body, standing on the ice, in meters. */
export const buildPlayer = (lib: Library, color: string, role: SkaterRole | "fan", face: number): Group => {
  const person = new Group();
  const sway = new Group();
  const rig = new Group();
  rig.scale.setScalar(BODY_SCALE);
  rig.rotation.x = role === "fan" ? 0 : 0.22;

  const joint = (
    root: Object3D,
    names: string[],
    material: MeshStandardMaterial,
    pivot: [number, number, number],
    rotation: [number, number, number],
    mirror = false,
  ) => {
    const hinge = new Group();
    hinge.position.set(pivot[0], pivot[1], pivot[2]);
    hinge.rotation.set(rotation[0], rotation[1], rotation[2]);
    for (const name of names) {
      const node = find(root, name);
      if (!node) continue;
      const worn = paint(node, material, mirror);
      worn.position.set(-pivot[0], -pivot[1], -pivot[2]);
      hinge.add(worn);
    }
    rig.add(hinge);
    return hinge;
  };
  sway.add(rig);
  person.add(sway);
  person.userData.photo = true;
  person.userData.legs = [sway, new Group()];

  const jersey = role === "ref" ? "#f4f6f8" : color;
  const pants = role === "ref" ? "#111111" : "#1a1e28";
  const gear = lib.gear.scene;
  const people = lib.people.scene;
  const shot = lib.maps.faces[face % lib.maps.faces.length]!;
  const skinMat = new MeshStandardMaterial({
    map: lib.maps.skin,
    normalMap: lib.maps.skinNormal,
    roughness: 0.55,
    metalness: 0,
  });
  const faceMat = new MeshStandardMaterial({
    map: shot.color,
    normalMap: shot.normal,
    roughness: 0.45,
    metalness: 0,
  });
  const uniform = (tint: string) =>
    new MeshStandardMaterial({
      color: new Color(tint),
      map: lib.maps.cloth,
      normalMap: lib.maps.clothNormal,
      roughness: 0.68,
      metalness: 0,
    });

  const put = (root: Object3D, name: string, material: MeshStandardMaterial, mirror = false) => {
    const node = find(root, name);
    if (node) rig.add(paint(node, material, mirror));
  };

  put(gear, "jersey", uniform(jersey));
  put(gear, "belt", cloth("#1a1a1a", 0.45));
  put(people, "collar", uniform(jersey));
  if (role !== "fan") put(people, "helmet", cloth(role === "ref" ? "#111111" : color, 0.32, 0.25));
  const head = lib.faces[face % lib.faces.length]!;
  put(head.scene, "near", faceMat);

  if (role === "fan") {
    put(gear, "pants", uniform(pants));
    put(gear, "shoe", cloth("#141414", 0.38, 0.15));
    put(gear, "shoe", cloth("#141414", 0.38, 0.15), true);
    put(gear, "sock", uniform(color));
    put(gear, "sock", uniform(color), true);
    joint(people, ["arm", "wrist", "hand"], skinMat, [0.15, 0.66, 0.04], [0, 0, 0]);
    joint(people, ["arm", "wrist", "hand"], skinMat, [-0.15, 0.66, 0.04], [0, 0, 0], true);
    return person;
  }

  const leg = () => {
    const hip = new Group();
    const hipAt: [number, number, number] = [0.09, 0.5, 0.02];
    hip.position.set(...hipAt);
    const thigh = new Mesh(new CylinderGeometry(0.055, 0.048, 0.24, 8), uniform(pants));
    thigh.position.y = -0.12;
    thigh.castShadow = true;
    const knee = new Group();
    const kneeAt: [number, number, number] = [0.09, 0.25, 0.02];
    knee.position.set(kneeAt[0] - hipAt[0], kneeAt[1] - hipAt[1], kneeAt[2] - hipAt[2]);
    knee.rotation.x = 0.55;
    for (const name of ["sock", "shoe"]) {
      const node = find(gear, name);
      if (!node) continue;
      const worn = paint(node, name === "shoe" ? cloth("#141414", 0.38, 0.15) : uniform(role === "ref" ? "#111111" : color), false);
      worn.position.set(-kneeAt[0], -kneeAt[1], -kneeAt[2]);
      knee.add(worn);
    }
    if (role === "goalie") {
      const pad = new Mesh(new BoxGeometry(0.1, 0.28, 0.08), uniform("#f4f6f8"));
      pad.position.set(0, -0.08, 0.04);
      knee.add(pad);
    }
    hip.add(thigh, knee);
    return hip;
  };
  const right = leg();
  const left = leg();
  const flip = new Group();
  flip.scale.x = -1;
  flip.add(left);
  rig.add(right, flip);
  person.userData.legs = [right, left];

  joint(people, ["arm", "wrist", "hand"], skinMat, [0.15, 0.66, 0.04], [-0.7, 0.1, -0.2]);
  joint(people, ["arm", "wrist", "hand"], skinMat, [-0.15, 0.66, 0.04], [-0.7, -0.1, 0.2], true);

  const stick = new Group();
  const black = cloth("#161616", 0.42);
  const shaft = new Mesh(new CylinderGeometry(0.011, 0.012, 0.85, 8), black);
  shaft.position.set(0.02, 0.36, 0.22);
  shaft.rotation.x = 0.85;
  shaft.rotation.z = 0.12;
  shaft.castShadow = true;
  const blade = new Mesh(new BoxGeometry(0.16, 0.012, 0.045), black);
  blade.position.set(0.04, 0.04, 0.5);
  blade.rotation.y = 0.4;
  stick.add(shaft, blade);
  rig.add(stick);
  person.userData.stick = stick;
  return person;
};

export const loadLibrary = books;

export const dressFans = async (): Promise<Group[]> => {
  const lib = await books();
  const shirts = ["#1b2430", "#c8102e", "#0a3d91", "#efeae2", "#243528", "#6e3d2c", "#101318", "#d8c4a1"];
  return shirts.map((color, index) => buildPlayer(lib, color, "fan", index));
};

export const dressPhoto = async (home: string, away: string) => {
  const lib = await books();
  const six = (color: string, shift: number) =>
    Array.from({ length: 6 }, (_, index) => buildPlayer(lib, color, index === 5 ? "goalie" : "skater", index + shift));
  return {
    home: six(home, 0),
    away: six(away, 1),
    officials: Array.from({ length: 4 }, (_, index) => buildPlayer(lib, "#f4f6f8", "ref", index)),
  };
};
