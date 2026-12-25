import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from "three";

/** A skater stands this tall, skates included. The sheet is in meters. */
export const SKATER_HEIGHT = 1.86;

export type SkaterRole = "skater" | "goalie" | "ref";

const cloth = (color: string, roughness = 0.55) =>
  new MeshStandardMaterial({ color, roughness });

/** A hockey player built to scale. Legs are separate so they can stride. */
export const buildSkater = (color: string, role: SkaterRole): Group => {
  const person = new Group();
  const jersey = role === "ref" ? "#f4f6f8" : color;
  const pants = role === "ref" ? "#111111" : "#141c28";
  const sock = role === "ref" ? "#111111" : color;

  const leg = (x: number) => {
    const limb = new Group();
    limb.position.set(x, 0.96, 0);
    const thigh = new Mesh(new BoxGeometry(0.16, 0.42, 0.18), cloth(pants));
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    const shin = new Mesh(new BoxGeometry(0.14, 0.4, 0.16), cloth(sock));
    shin.position.y = -0.52;
    shin.castShadow = true;
    const boot = new Mesh(new BoxGeometry(0.12, 0.1, 0.28), cloth("#1a1a1a", 0.4));
    boot.position.set(0, -0.74, 0.04);
    boot.castShadow = true;
    const blade = new Mesh(
      new BoxGeometry(0.012, 0.02, 0.3),
      new MeshStandardMaterial({ color: "#d5dbe3", metalness: 0.85, roughness: 0.2 }),
    );
    blade.position.set(0, -0.8, 0.04);
    limb.add(thigh, shin, boot, blade);
    return limb;
  };

  const left = leg(-0.12);
  const right = leg(0.12);
  person.add(left, right);
  person.userData.legs = [left, right];

  const torso = new Mesh(new BoxGeometry(0.46, 0.52, 0.26), cloth(jersey));
  torso.position.y = 1.28;
  torso.castShadow = true;
  person.add(torso);

  if (role === "ref") {
    for (const y of [1.16, 1.28, 1.4]) {
      const band = new Mesh(new BoxGeometry(0.47, 0.035, 0.27), cloth("#111"));
      band.position.y = y;
      person.add(band);
    }
  }

  for (const x of [-0.3, 0.3]) {
    const arm = new Mesh(new BoxGeometry(0.12, 0.46, 0.12), cloth(jersey));
    arm.position.set(x, 1.18, 0.02);
    arm.castShadow = true;
    person.add(arm);
    const glove = new Mesh(new BoxGeometry(0.1, 0.1, 0.12), cloth("#1c1c1c", 0.45));
    glove.position.set(x * 0.95, 0.9, 0.08);
    person.add(glove);
  }

  const head = new Mesh(
    new SphereGeometry(0.13, 20, 16),
    new MeshStandardMaterial({ color: "#e0b090", roughness: 0.65 }),
  );
  head.position.y = 1.66;
  head.castShadow = true;
  person.add(head);

  const shell = new Mesh(
    new SphereGeometry(role === "goalie" ? 0.17 : 0.15, 20, 14),
    cloth(role === "ref" ? "#111111" : color, 0.4),
  );
  shell.scale.set(1, 0.82, 1.08);
  shell.position.y = role === "goalie" ? 1.7 : 1.68;
  shell.castShadow = true;
  person.add(shell);

  const bar = new MeshStandardMaterial({ color: "#e8edf2", metalness: 0.55, roughness: 0.28 });
  for (let i = 0; i < 4; i++) {
    const cage = new Mesh(new CylinderGeometry(0.006, 0.006, 0.12, 6), bar);
    cage.position.set(-0.045 + i * 0.03, 1.62, 0.13);
    person.add(cage);
  }

  const stick = new Group();
  const shaft = new Mesh(new CylinderGeometry(0.012, 0.014, 1.35, 8), cloth("#1a1a1a", 0.45));
  shaft.position.set(0.34, 0.72, 0.16);
  shaft.rotation.z = role === "goalie" ? 0.08 : 0.22;
  const blade = new Mesh(
    new BoxGeometry(role === "goalie" ? 0.36 : 0.26, 0.018, 0.07),
    cloth("#111", 0.4),
  );
  blade.position.set(0.46, 0.05, 0.22);
  blade.rotation.y = 0.5;
  stick.add(shaft, blade);
  person.add(stick);
  person.userData.stick = stick;

  if (role === "goalie") {
    const pad = cloth("#f7f8fa", 0.5);
    for (const x of [-0.14, 0.14]) {
      const legPad = new Mesh(new BoxGeometry(0.18, 0.7, 0.2), pad);
      legPad.position.set(x, 0.5, 0.08);
      legPad.castShadow = true;
      person.add(legPad);
    }
  }

  return person;
};
