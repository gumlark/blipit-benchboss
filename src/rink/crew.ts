import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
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

/** The photographs are already in meters, about 1.86 tall. Do not scale them down. */
export const BODY_SCALE = 1;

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
  new MeshPhysicalMaterial({
    color: new Color(color),
    roughness,
    metalness,
    sheen: 0.35,
    sheenColor: new Color("#ffffff"),
    clearcoat: metalness > 0 ? 0.4 : 0.08,
    clearcoatRoughness: 0.4,
  });

const paint = (node: Object3D, material: MeshPhysicalMaterial, mirror: boolean) => {
  const worn = node.clone(true);
  const mat = mirror ? material.clone() : material;
  if (mirror) {
    worn.scale.x *= -1;
    mat.normalScale.x = -1;
  }
  worn.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.material = mat;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  return worn;
};

/** One photographed body, standing on the ice, in meters. */
export const buildPlayer = (lib: Library, color: string, role: SkaterRole | "fan", face: number): Group => {
  const person = new Group();
  const sway = new Group();
  const rig = new Group();
  rig.scale.setScalar(BODY_SCALE);
  rig.rotation.x = 0.12;
  sway.add(rig);
  person.add(sway);
  person.userData.photo = true;
  person.userData.legs = [sway, new Group()];

  const jersey = role === "ref" ? "#f4f6f8" : color;
  const pants = role === "ref" ? "#111111" : "#1a1e28";
  const gear = lib.gear.scene;
  const people = lib.people.scene;
  const shot = lib.maps.faces[face % lib.maps.faces.length]!;
  const skinMat = new MeshPhysicalMaterial({
    map: lib.maps.skin,
    normalMap: lib.maps.skinNormal,
    roughness: 0.55,
    metalness: 0,
  });
  const faceMat = new MeshPhysicalMaterial({
    map: shot.color,
    normalMap: shot.normal,
    roughness: 0.45,
    metalness: 0,
  });
  const uniform = (tint: string) =>
    new MeshPhysicalMaterial({
      color: new Color(tint),
      map: lib.maps.cloth,
      normalMap: lib.maps.clothNormal,
      roughness: 0.68,
      metalness: 0,
    });

  const put = (root: Object3D, name: string, material: MeshPhysicalMaterial, mirror = false) => {
    const node = find(root, name);
    if (node) rig.add(paint(node, material, mirror));
  };

  put(gear, "jersey", uniform(jersey));
  put(gear, "pants", uniform(pants));
  put(gear, "belt", cloth("#1a1a1a", 0.45));
  put(gear, "shoe", cloth("#141414", 0.38, 0.15));
  put(gear, "shoe", cloth("#141414", 0.38, 0.15), true);
  put(gear, "sock", uniform(role === "ref" ? "#111111" : color));
  put(gear, "sock", uniform(role === "ref" ? "#111111" : color), true);
  put(people, "collar", uniform(jersey));
  put(people, "arm", skinMat);
  put(people, "arm", skinMat, true);
  put(people, "hand", skinMat);
  put(people, "hand", skinMat, true);
  put(people, "wrist", skinMat);
  put(people, "wrist", skinMat, true);
  if (role !== "fan") put(people, "helmet", cloth(role === "ref" ? "#111111" : color, 0.32, 0.25));
  const head = lib.faces[face % lib.faces.length]!;
  put(head.scene, "near", faceMat);

  if (role === "fan") {
    return person;
  }

  const stick = new Group();
  const black = cloth("#161616", 0.42);
  const shaft = new Mesh(new CylinderGeometry(0.013, 0.015, 1.15, 10), black);
  shaft.position.set(0.48, 0.62, 0.26);
  shaft.rotation.z = 0.4;
  shaft.rotation.x = 0.18;
  shaft.castShadow = true;
  const blade = new Mesh(new BoxGeometry(role === "goalie" ? 0.4 : 0.3, 0.012, 0.065), black);
  blade.position.set(0.64, 0.05, 0.36);
  blade.rotation.y = 0.55;
  stick.add(shaft, blade);
  sway.add(stick);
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
