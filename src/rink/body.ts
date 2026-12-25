import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from "three";

/** A skater stands this tall, skates included. The sheet is in meters. */
export const SKATER_HEIGHT = 1.86;

export type SkaterRole = "skater" | "goalie" | "ref";

const cloth = (color: string, roughness = 0.62) => new MeshStandardMaterial({ color, roughness });
const skin = new MeshStandardMaterial({ color: "#e4b48c", roughness: 0.62 });
const steel = new MeshStandardMaterial({ color: "#d5dbe3", metalness: 0.86, roughness: 0.2 });
const black = cloth("#141414", 0.45);

/** A limb that stays attached: the mesh hangs from the joint at the top of the group. */
const hung = (radius: number, length: number, material: MeshStandardMaterial) => {
  const mesh = new Mesh(new CylinderGeometry(radius, radius * 0.86, length, 12), material);
  mesh.position.y = -length / 2;
  mesh.castShadow = true;
  return mesh;
};

/**
 * One connected hockey player. Joints are empty groups, so a stride bends the knee
 * without pulling the thigh off the hip.
 */
export const buildSkater = (color: string, role: SkaterRole): Group => {
  const person = new Group();
  const rig = new Group();
  rig.rotation.x = 0.2;
  person.add(rig);

  const jersey = role === "ref" ? "#f7f7f7" : color;
  const pants = role === "ref" ? "#1a1a1a" : "#161b24";
  const sock = role === "ref" ? "#1a1a1a" : color;

  const leg = (x: number) => {
    const hip = new Group();
    hip.position.set(x, 0.98, 0);
    hip.add(hung(0.075, 0.4, cloth(pants)));
    const knee = new Group();
    knee.position.y = -0.4;
    knee.rotation.x = 0.48;
    knee.add(hung(0.055, 0.38, cloth(sock)));
    const band = new Mesh(new CylinderGeometry(0.058, 0.058, 0.035, 12), cloth("#f4f7fb"));
    band.position.y = -0.12;
    const boot = new Mesh(new BoxGeometry(0.09, 0.08, 0.24), black);
    boot.position.set(0, -0.4, 0.04);
    boot.castShadow = true;
    const blade = new Mesh(new BoxGeometry(0.01, 0.016, 0.26), steel);
    blade.position.set(0, -0.45, 0.04);
    knee.add(band, boot, blade);
    if (role === "goalie") {
      const pad = new Mesh(new BoxGeometry(0.16, 0.55, 0.1), cloth("#f7f8fa", 0.5));
      pad.position.set(0, -0.2, 0.06);
      pad.castShadow = true;
      knee.add(pad);
    }
    hip.add(knee);
    return { hip, knee };
  };

  const left = leg(-0.1);
  const right = leg(0.1);
  rig.add(left.hip, right.hip);
  person.userData.legs = [left.hip, right.hip];
  person.userData.knees = [left.knee, right.knee];

  const torso = new Mesh(new CylinderGeometry(0.16, 0.15, 0.48, 14), cloth(jersey));
  torso.position.set(0, 1.22, 0.02);
  torso.castShadow = true;
  const yoke = new Mesh(new CylinderGeometry(0.175, 0.16, 0.08, 14), cloth("#f4f7fb", 0.55));
  yoke.position.set(0, 1.44, 0.02);
  rig.add(torso, yoke);

  if (role === "ref") {
    for (const y of [1.1, 1.24, 1.36]) {
      const stripe = new Mesh(new CylinderGeometry(0.168, 0.168, 0.02, 14), black);
      stripe.position.set(0, y, 0.02);
      rig.add(stripe);
    }
  }

  const head = new Mesh(new SphereGeometry(0.11, 16, 12), skin);
  head.position.set(0, 1.64, 0.05);
  head.castShadow = true;
  const shell = new Mesh(new SphereGeometry(0.135, 16, 12), cloth(role === "ref" ? "#111" : color, 0.35));
  shell.scale.set(1, 0.78, 1.05);
  shell.position.set(0, 1.66, 0.04);
  shell.castShadow = true;
  rig.add(head, shell);
  const cage = new MeshStandardMaterial({ color: "#e8edf2", metalness: 0.55, roughness: 0.28 });
  for (let i = 0; i < 4; i++) {
    const bar = new Mesh(new CylinderGeometry(0.004, 0.004, 0.1, 6), cage);
    bar.position.set(-0.045 + i * 0.03, 1.58, 0.16);
    rig.add(bar);
  }

  const stick = new Group();
  const shaft = new Mesh(new CylinderGeometry(0.012, 0.014, 1.05, 8), black);
  shaft.position.set(0.05, 0.78, 0.28);
  shaft.rotation.z = 0.22;
  shaft.rotation.x = 0.42;
  shaft.castShadow = true;
  const blade = new Mesh(new BoxGeometry(role === "goalie" ? 0.34 : 0.26, 0.015, 0.055), black);
  blade.position.set(0.16, 0.28, 0.48);
  blade.rotation.y = 0.45;
  stick.add(shaft, blade);
  rig.add(stick);
  person.userData.stick = stick;
  person.userData.hold = true;

  for (const side of [-1, 1]) {
    const arm = new Group();
    arm.position.set(side * 0.2, 1.4, 0.06);
    arm.rotation.z = side * -0.35;
    arm.rotation.x = 0.7;
    arm.add(hung(0.045, 0.28, cloth(jersey)));
    const elbow = new Group();
    elbow.position.y = -0.28;
    elbow.rotation.x = 0.4;
    elbow.add(hung(0.038, 0.26, cloth(jersey)));
    const gloveColor = role === "goalie" && side < 0 ? "#f4f4f4" : "#1a1a1a";
    const glove = new Mesh(new SphereGeometry(role === "goalie" && side < 0 ? 0.07 : 0.045, 10, 8), cloth(gloveColor, 0.5));
    glove.position.y = -0.28;
    elbow.add(glove);
    arm.add(elbow);
    rig.add(arm);
  }

  return person;
};

/** A seated spectator. Same materials as a skater, no stick, no stride. */
export const buildSpectator = (color: string): Group => {
  const person = new Group();
  const torso = new Mesh(new CylinderGeometry(0.14, 0.15, 0.36, 10), cloth(color));
  torso.position.y = 0.42;
  const head = new Mesh(new SphereGeometry(0.1, 12, 10), skin);
  head.position.y = 0.7;
  person.add(torso, head);
  return person;
};
