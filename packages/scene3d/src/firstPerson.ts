import {
  BoxGeometry,
  Group,
  Mesh,
  MeshPhongMaterial,
  SphereGeometry,
  type PerspectiveCamera,
} from "three";
import type { Player, Team } from "@blipit/league";
import type { Actor } from "@blipit/engine";

export function handCam(camera: PerspectiveCamera) {
  const group = new Group(),
    field = new Group(),
    goal = new Group();
  group.add(field, goal);
  camera.add(group);
  const shell = new MeshPhongMaterial({ color: 0x102336 });
  const patch = new MeshPhongMaterial(),
    sleeve = new MeshPhongMaterial();
  const tape = new MeshPhongMaterial(),
    white = new MeshPhongMaterial({ color: 0xf6f6eb });
  function pad(
    parent: Group,
    m: MeshPhongMaterial,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    round = false,
  ) {
    const mesh = new Mesh(round ? new SphereGeometry(0.5, 14, 10) : new BoxGeometry(1, 1, 1), m);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.z = angle;
    parent.add(mesh);
  }
  // Stick extends across two articulated cuffs. Local coordinates are fractions
  // of the frame height. Drawing the hands near the lens keeps them above the ice.
  pad(field, shell, 0, -0.83, -0.12, 1.85, 0.071, 0.075, -0.18);
  pad(field, tape, -0.84, -0.677, -0.12, 0.18, 0.089, 0.095, -0.18);
  for (const k of [-1, 1]) {
    const x = 0.54 * k,
      y = -0.825 - 0.1 * k;
    pad(field, sleeve, x + 0.22 * k, y - 0.28, 0, 0.39, 0.63, 0.38, k * 0.61);
    pad(field, patch, x + 0.166 * k, y - 0.195, 0, 0.41, 0.075, 0.39, k * 0.61);
    pad(field, shell, x, y, 0.025, 0.44, 0.42, 0.43, k * 0.52, true);
    for (let n = 0; n < 3; n++)
      pad(field, patch, x + (n - 1) * 0.089, y + 0.06, 0.186, 0.066, 0.174, 0.066, k * 0.32, true);
  }
  // Catcher opposite the stick. Blocker stays square to the shooter.
  pad(goal, shell, -0.68, -0.91, 0.09, 0.52, 0.68, 0.28, 0.44, true);
  pad(goal, white, -0.66, -0.88, 0.11, 0.48, 0.66, 0.26, 0.44, true);
  pad(goal, patch, -0.59, -0.87, 0.22, 0.27, 0.39, 0.092, 0.62, true);
  pad(goal, shell, -0.58, -0.84, 0.235, 0.195, 0.31, 0.11, 0.62, true);
  pad(goal, shell, 0.52, -0.85, -0.14, 0.077, 1.06, 0.089, -0.38);
  pad(goal, tape, 0.7, -0.38, -0.14, 0.087, 0.24, 0.098, -0.38);
  pad(goal, white, 0.57, -0.91, 0, 0.41, 0.53, 0.26, 0.19);
  pad(goal, patch, 0.58, -0.83, 0.14, 0.39, 0.054, 0.028, 0.19);
  pad(goal, shell, 0.55, -0.93, 0.14, 0.39, 0.048, 0.032, 0.19);
  return (a?: Actor, player?: Player, team?: Team, time = 0) => {
    group.visible =
      !!a && !!player && !!team && a.i < 40 && a.action !== "bench" && a.action !== "fight";
    if (!group.visible || !player || !team || !a) return;
    const keeper = player.position === "G";
    goal.visible = keeper;
    field.visible = !keeper;
    sleeve.color.set(a.side === 0 ? team.away : team.home);
    patch.color.set(a.side === 0 ? team.primary : team.secondary);
    tape.color.set(player.tape);
    const k = (player.hand === "L" ? -1 : 1) * (keeper ? -1 : 1);
    const h = 1.7 * Math.tan((camera.fov * Math.PI) / 360);
    const lean = 0.017 * Math.sin(time * 0.92) * Math.min(1, Math.hypot(a.vx, a.vy) / 18);
    const reach =
      keeper && a.action === "save" ? 0.16 : a.action === "shoot" || a.action === "pass" ? 0.1 : 0;
    group.position.set(0, h * (lean + reach - 0.09), -1.7);
    group.rotation.z = k * (lean + reach);
    group.scale.set(k * h * Math.min(1.4, camera.aspect), h, h * 0.72);
  };
}
