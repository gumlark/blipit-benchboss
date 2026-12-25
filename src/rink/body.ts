import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
} from "three";

/** A skater stands this tall, skates included. The sheet is in meters. */
export const SKATER_HEIGHT = 1.86;

export type SkaterRole = "skater" | "goalie" | "ref";

const cloth = (color: string, roughness = 0.55) => new MeshStandardMaterial({ color, roughness });

const steel = new MeshStandardMaterial({ color: "#d5dbe3", metalness: 0.85, roughness: 0.22 });

/**
 * A hockey player at broadcast scale.
 * The root is turned by the camera loop, so the lean lives on an inner rig.
 * Stride overwrites the hip group's rotation.x, so the knee bend is on the shin.
 */
export const buildSkater = (color: string, role: SkaterRole): Group => {
  const person = new Group();
  const rig = new Group();
  rig.rotation.x = 0.16;
  person.add(rig);

  const jersey = role === "ref" ? "#f4f6f8" : color;
  const pants = role === "ref" ? "#111111" : "#121820";
  const sock = role === "ref" ? "#111111" : color;

  const leg = (x: number) => {
    const limb = new Group();
    limb.position.set(x, 0.98, 0);
    const thigh = new Mesh(new BoxGeometry(0.16, 0.4, 0.18), cloth(pants));
    thigh.position.y = -0.16;
    thigh.castShadow = true;
    const knee = new Group();
    knee.position.y = -0.36;
    knee.rotation.x = 0.42;
    const shin = new Mesh(new BoxGeometry(0.13, 0.38, 0.15), cloth(sock));
    shin.position.y = -0.18;
    shin.castShadow = true;
    const stripe = new Mesh(new BoxGeometry(0.135, 0.04, 0.155), cloth("#f4f7fb"));
    stripe.position.y = -0.08;
    const boot = new Mesh(new BoxGeometry(0.11, 0.09, 0.26), cloth("#161616", 0.4));
    boot.position.set(0, -0.4, 0.05);
    boot.castShadow = true;
    const blade = new Mesh(new BoxGeometry(0.012, 0.018, 0.28), steel);
    blade.position.set(0, -0.46, 0.05);
    knee.add(shin, stripe, boot, blade);
    if (role === "goalie") {
      const pad = new Mesh(new BoxGeometry(0.2, 0.62, 0.16), cloth("#f7f8fa", 0.48));
      pad.position.set(0, -0.22, 0.1);
      pad.castShadow = true;
      limb.add(pad);
    }
    limb.add(thigh, knee);
    return limb;
  };

  const left = leg(-0.11);
  const right = leg(0.11);
  rig.add(left, right);
  person.userData.legs = [left, right];

  const torso = new Mesh(new BoxGeometry(0.48, 0.5, 0.24), cloth(jersey));
  torso.position.set(0, 1.22, 0.02);
  torso.castShadow = true;
  rig.add(torso);

  const yoke = new Mesh(new BoxGeometry(0.5, 0.1, 0.26), cloth("#f4f7fb", 0.5));
  yoke.position.set(0, 1.42, 0.02);
  rig.add(yoke);

  if (role === "ref") {
    for (const y of [1.1, 1.22, 1.34]) {
      const band = new Mesh(new BoxGeometry(0.49, 0.03, 0.25), cloth("#111"));
      band.position.set(0, y, 0.02);
      rig.add(band);
    }
  } else {
    const plate = new Mesh(new BoxGeometry(0.16, 0.18, 0.01), cloth("#f7f7f2"));
    plate.position.set(0, 1.24, -0.12);
    rig.add(plate);
  }

  for (const x of [-1, 1]) {
    const arm = new Group();
    arm.position.set(x * 0.3, 1.38, 0.04);
    arm.rotation.z = x * -0.18;
    arm.rotation.x = 0.5;
    const sleeve = new Mesh(new BoxGeometry(0.12, 0.42, 0.12), cloth(jersey));
    sleeve.position.y = -0.18;
    sleeve.castShadow = true;
    const gloveColor = role === "goalie" ? (x < 0 ? "#f4f4f4" : jersey) : "#1c1c1c";
    const glove = new Mesh(
      new BoxGeometry(role === "goalie" ? 0.16 : 0.1, role === "goalie" && x < 0 ? 0.16 : 0.1, 0.12),
      cloth(gloveColor, 0.45),
    );
    glove.position.y = -0.42;
    arm.add(sleeve, glove);
    rig.add(arm);
  }

  const head = new Mesh(new SphereGeometry(0.12, 18, 14), new MeshStandardMaterial({ color: "#e0b090", roughness: 0.65 }));
  head.position.set(0, 1.62, 0.04);
  head.castShadow = true;
  rig.add(head);

  const shell = new Mesh(new SphereGeometry(role === "goalie" ? 0.16 : 0.145, 18, 12), cloth(role === "ref" ? "#111" : color, 0.38));
  shell.scale.set(1, 0.8, 1.08);
  shell.position.set(0, 1.64, 0.04);
  shell.castShadow = true;
  rig.add(shell);

  const bar = new MeshStandardMaterial({ color: "#e8edf2", metalness: 0.5, roughness: 0.3 });
  for (let i = 0; i < 4; i++) {
    const cage = new Mesh(new CylinderGeometry(0.005, 0.005, 0.1, 6), bar);
    cage.position.set(-0.04 + i * 0.027, 1.58, 0.15);
    rig.add(cage);
  }

  const stick = new Group();
  const shaft = new Mesh(new CylinderGeometry(0.012, 0.014, 1.15, 8), cloth("#1a1a1a", 0.45));
  shaft.position.set(0.28, 0.62, 0.22);
  shaft.rotation.z = 0.35;
  shaft.rotation.x = 0.15;
  const blade = new Mesh(new BoxGeometry(role === "goalie" ? 0.38 : 0.28, 0.016, 0.06), cloth("#111", 0.4));
  blade.position.set(0.42, 0.08, 0.32);
  blade.rotation.y = 0.6;
  stick.add(shaft, blade);
  rig.add(stick);
  person.userData.stick = stick;

  return person;
};
