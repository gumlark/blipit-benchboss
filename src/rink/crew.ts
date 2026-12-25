import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  Object3D,
  type Material,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import peopleUrl from "./assets/people-near.glb?url";
import gearUrl from "./assets/equipment-near.glb?url";
import face1 from "./assets/faces/sports-male-01.glb?url";
import face2 from "./assets/faces/sports-male-02.glb?url";
import face3 from "./assets/faces/sports-male-03.glb?url";
import face4 from "./assets/faces/sports-male-04.glb?url";
import { SKATER_HEIGHT } from "./body";
import type { SkaterRole } from "./body";

/** The helmet crown sits at 30,590 units, and every node is scaled by 2. */
const CROWN = 30590 * 2;
export const BODY_SCALE = SKATER_HEIGHT / CROWN;

const SKIN = ["#e0ac86", "#c68642", "#8d5524", "#f1c9a5"];

const loader = new GLTFLoader();
const load = (url: string) => loader.loadAsync(url);

type Library = { people: GLTF; gear: GLTF; faces: GLTF[] };

let library: Promise<Library> | null = null;
const books = () =>
  (library ??= Promise.all([load(peopleUrl), load(gearUrl), load(face1), load(face2), load(face3), load(face4)]).then(
    ([people, gear, ...faces]) => ({ people, gear, faces }),
  ));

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

const paint = (node: Object3D, material: Material, mirror: boolean) => {
  const worn = node.clone(true);
  if (mirror) worn.scale.x *= -1;
  worn.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.material = material;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  return worn;
};

/** One photographed body, standing on the ice, in meters. */
export const buildPlayer = (lib: Library, color: string, role: SkaterRole, face: number): Group => {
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
  const pants = role === "ref" ? "#111111" : "#141820";
  const skin = SKIN[face % SKIN.length]!;
  const gear = lib.gear.scene;
  const people = lib.people.scene;

  const put = (root: Object3D, name: string, material: Material, mirror = false) => {
    const node = find(root, name);
    if (node) rig.add(paint(node, material, mirror));
  };

  put(gear, "jersey", cloth(jersey, 0.72));
  put(gear, "pants", cloth(pants, 0.78));
  put(gear, "belt", cloth("#1a1a1a", 0.45));
  put(gear, "shoe", cloth("#141414", 0.38, 0.15));
  put(gear, "shoe", cloth("#141414", 0.38, 0.15), true);
  put(gear, "sock", cloth(role === "ref" ? "#111111" : color, 0.7));
  put(gear, "sock", cloth(role === "ref" ? "#111111" : color, 0.7), true);
  put(people, "collar", cloth(jersey, 0.7));
  put(people, "arm", cloth(skin, 0.52));
  put(people, "arm", cloth(skin, 0.52), true);
  put(people, "hand", cloth(skin, 0.5));
  put(people, "hand", cloth(skin, 0.5), true);
  put(people, "wrist", cloth(skin, 0.5));
  put(people, "wrist", cloth(skin, 0.5), true);
  put(people, "helmet", cloth(role === "ref" ? "#111111" : color, 0.32, 0.25));
  const head = lib.faces[face % lib.faces.length]!;
  put(head.scene, "near", cloth(skin, 0.48));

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
