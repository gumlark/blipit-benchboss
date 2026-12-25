import {
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
} from "three";
import { wears } from "./kit";

/** Rocketbox bodies are about this tall, in their own units. A skater should stand 1.86 m. */
const BODY_HEIGHT = 30590;
const SKATER_HEIGHT = 1.86;

export const KIT_PARTS = ["jersey", "pants", "belt", "shoe", "sock", "collar", "arm", "hand", "wrist", "face"] as const;

const MIRROR = new Set(["arm", "hand", "wrist", "shoe", "sock"]);

const find = (root: Object3D, name: string) => {
  let found: Object3D | undefined;
  root.traverse((node) => {
    if (node.name === name) found = node;
  });
  return found;
};

const paint = (node: Object3D, color: string) => {
  node.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    const material = (mesh.material as MeshStandardMaterial).clone();
    material.color.set(color);
    material.side = DoubleSide;
    mesh.material = material;
    mesh.castShadow = true;
  });
};

const adopt = (root: Object3D, name: string, mirror: boolean) => {
  const source = find(root, name);
  if (!source) return null;
  const copy = source.clone(true);
  copy.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.material = (mesh.material as MeshStandardMaterial).clone();
    (mesh.material as MeshStandardMaterial).side = DoubleSide;
  });
  if (mirror) copy.scale.x = -1;
  return copy;
};

export type SkaterRole = "skater" | "goalie" | "ref";

/** A person from the shared meshes, plus a hockey helmet, stick, and skates. */
export const buildSkater = (
  people: Object3D,
  equipment: Object3D,
  face: Object3D,
  color: string,
  role: SkaterRole,
): Group => {
  const kit = new Group();
  const sources: Record<string, Object3D> = {
    jersey: equipment,
    pants: equipment,
    belt: equipment,
    shoe: equipment,
    sock: equipment,
    collar: people,
    arm: people,
    hand: people,
    wrist: people,
    face,
  };
  for (const name of KIT_PARTS) {
    if (!wears(name) && name !== "face") continue;
    const piece = adopt(sources[name]!, name === "face" ? "near" : name, MIRROR.has(name));
    if (!piece) continue;
    if (name === "jersey") paint(piece, role === "ref" ? "#f4f4f4" : color);
    if (name === "pants") paint(piece, role === "ref" ? "#111111" : "#1a2330");
    if (name === "sock") paint(piece, role === "ref" ? "#111111" : color);
    if (name === "shoe") paint(piece, "#161616");
    kit.add(piece);
    if (MIRROR.has(name)) {
      const twin = adopt(sources[name]!, name, false);
      if (twin) {
        if (name === "sock") paint(twin, role === "ref" ? "#111111" : color);
        if (name === "shoe") paint(twin, "#161616");
        kit.add(twin);
      }
    }
  }
  kit.scale.setScalar(SKATER_HEIGHT / BODY_HEIGHT);

  const person = new Group();
  person.add(kit);

  const shell = new Mesh(
    new SphereGeometry(role === "goalie" ? 0.2 : 0.16, 18, 14),
    new MeshStandardMaterial({ color: role === "ref" ? "#111" : color, roughness: 0.45 }),
  );
  shell.scale.set(1, 0.86, 1.05);
  shell.position.y = role === "goalie" ? 1.78 : 1.72;
  shell.castShadow = true;
  person.add(shell);

  const cage = new MeshStandardMaterial({ color: "#d9dde3", metalness: 0.6, roughness: 0.3 });
  for (let i = 0; i < 4; i++) {
    const bar = new Mesh(new BoxGeometry(0.012, 0.16, 0.012), cage);
    bar.position.set(-0.045 + i * 0.03, 1.66, 0.14);
    person.add(bar);
  }

  const shaft = new Mesh(
    new BoxGeometry(0.025, role === "goalie" ? 1.25 : 1.45, 0.02),
    new MeshStandardMaterial({ color: "#1a1a1a", roughness: 0.5 }),
  );
  shaft.position.set(0.28, role === "goalie" ? 0.7 : 0.78, 0.18);
  shaft.rotation.z = role === "goalie" ? 0.15 : 0.35;
  const blade = new Mesh(
    new BoxGeometry(role === "goalie" ? 0.42 : 0.28, 0.02, 0.07),
    new MeshStandardMaterial({ color: "#111", roughness: 0.4 }),
  );
  blade.position.set(0.42, 0.08, 0.28);
  const stick = new Group();
  stick.add(shaft, blade);
  person.add(stick);
  person.userData.stick = stick;

  const steel = new MeshStandardMaterial({ color: "#c5ccd4", metalness: 0.8, roughness: 0.2 });
  for (const x of [-0.14, 0.14]) {
    const skate = new Mesh(new BoxGeometry(0.02, 0.015, 0.28), steel);
    skate.position.set(x, 0.02, 0.04);
    person.add(skate);
  }

  if (role === "goalie") {
    const pad = new MeshStandardMaterial({ color: "#f4f7fb", roughness: 0.55 });
    for (const x of [-0.16, 0.16]) {
      const leg = new Mesh(new BoxGeometry(0.16, 0.72, 0.22), pad);
      leg.position.set(x, 0.48, 0.06);
      leg.castShadow = true;
      person.add(leg);
    }
  }

  return person;
};
