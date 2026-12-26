import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  InstancedMesh,
  Object3D,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Vector3,
  type Scene,
  type Material,
} from "three";
import { artwork, pick, seedOf, spectators, type SpectatorSeat } from "@blipit/sports-core/stage";
import type { Team } from "@blipit/league";
import { badge } from "./mark";

const TAU = Math.PI * 2;
const red = "#d94757",
  blue = "#3477bd";
const arc = (TAU * 28) / 4;
const perimeter = 2 * (144 + 29) + 4 * arc;
/** A rail leaving the long side at the right-hand corner, with a 28 foot turning radius. */
export function rim(t: number, offset = 0): [number, number] {
  const d = (t % 1) * perimeter,
    r = 28 + offset;
  const corner = (x: number, y: number, a: number): [number, number] => [
    x + r * Math.cos(a),
    y + r * Math.sin(a),
  ];
  if (d < 144) return [-72 + d, -42.5 - offset];
  if (d < 144 + arc) return corner(72, -14.5, (d - 144) / 28 - Math.PI / 2);
  if (d < 173 + arc) return [100 + offset, d - 144 - arc - 14.5];
  if (d < 173 + 2 * arc) return corner(72, 14.5, (d - 173 - arc) / 28);
  if (d < 317 + 2 * arc) return [72 - (d - 173 - 2 * arc), 42.5 + offset];
  if (d < 317 + 3 * arc) return corner(-72, 14.5, (d - 317 - 2 * arc) / 28 + Math.PI / 2);
  if (d < 346 + 3 * arc) return [-100 - offset, 14.5 - (d - 317 - 3 * arc)];
  return corner(-72, -14.5, (d - 346 - 3 * arc) / 28 + Math.PI);
}
const N = 256;
function surface(
  scene: Scene,
  a: number,
  h1: number,
  b: number,
  h2: number,
  material: Material,
  open = false,
) {
  const points: number[] = [],
    uv: number[] = [],
    faces: number[] = [];
  for (let i = 0; i <= N; i++) {
    const [x, z] = rim(i / N, a),
      [u, v] = rim(i / N, b);
    points.push(x, h1, z, u, h2, v);
    uv.push(i / N, 0, i / N, 1);
    const j = i * 2;
    if (i < N && !(open && Math.abs(x) < 35 && z < 0))
      faces.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);
  return mesh;
}

export function paintIce(c: CanvasRenderingContext2D, team: Team) {
  c.scale(c.canvas.width / 200, c.canvas.height / 85);
  c.translate(100, 42.5);
  const gradient = c.createLinearGradient(0, -42, 0, 42);
  gradient.addColorStop(0, "#b8d6ee");
  gradient.addColorStop(0.13, "#e9f6ff");
  gradient.addColorStop(0.68, "#f4fcff");
  gradient.addColorStop(1, "#c6e1f8");
  c.fillStyle = gradient;
  c.fillRect(-100, -42.5, 200, 85);
  const rect = (x: number, y: number, w: number, h: number, ink: string) => {
    c.fillStyle = ink;
    c.fillRect(x, y, w, h);
  };
  const circle = (x: number, y: number, r: number, color: string, w = 0) => {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    if (w) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  };
  rect(-0.5, -42.5, 1, 85, red);
  for (let i = -42; i < 43; i++) rect(-0.22, i, 0.44, 0.45, "#fff7fa");
  c.save();
  c.beginPath();
  c.arc(0, 42.5, 10, Math.PI, TAU);
  c.strokeStyle = red;
  c.lineWidth = 0.2;
  c.stroke();
  c.restore();
  for (const k of [-1, 1]) {
    rect(25 * k - 0.5, -42.5, 1, 85, blue);
    c.save();
    c.scale(k, 1);
    c.beginPath();
    c.moveTo(89, -4);
    c.lineTo(84.53, -4);
    c.arc(89, 0, 6, Math.PI + 0.7297, Math.PI - 0.7297, true);
    c.lineTo(89, 4);
    c.fillStyle = "#87d6f9";
    c.fill();
    c.strokeStyle = red;
    c.lineWidth = 0.2;
    c.stroke();
    rect(88.89, -40, 0.22, 80, red);
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(89, 11 * s);
      c.lineTo(100, 14 * s);
      c.lineWidth = 0.2;
      c.stroke();
      circle(69, s * 22, 15, red, 0.2);
      for (const i of [-1, 1]) {
        rect(69 + i * 3 - 0.1, s * 22 - 17, 0.2, 2.27, red);
        rect(69 + i * 3 - 0.1, s * 22 + 14.73, 0.2, 2.27, red);
        for (const j of [-1, 1]) {
          rect(69 + i * 2, s * 22 + j * 1, i * 3, 0.21 * j, red);
          rect(69 + i * 2, s * 22 + j * 1, 0.21 * i, j * 4, red);
        }
      }
      for (const x of [69, 20]) {
        circle(x, s * 22, 1, red);
        rect(x - 0.85, s * 22 - 0.43, 1.7, 0.15, "#fff");
        rect(x - 0.85, s * 22 + 0.28, 1.7, 0.15, "#fff");
      }
    }
    c.restore();
  }
  circle(0, 0, 15, blue, 0.22);
  c.save();
  c.globalAlpha = 0.75;
  badge(c, team, 0, 0, 23);
  c.restore();
  circle(0, 0, 0.48, blue);
  c.font = "900 2.6px sans-serif";
  c.textAlign = "center";
  for (const k of [-1, 1]) {
    c.save();
    c.rotate(k === 1 ? 0 : Math.PI);
    c.fillStyle = "#345877";
    c.fillText((team.city + " " + team.name).toUpperCase(), 0, -17, 31);
    c.restore();
  }
  // Ghost images of ceiling strips in the ice and fine scored skate marks.
  for (let col = 0; col < 8; col++) {
    const x = -86 + col * 25;
    for (const y of [-29, 32]) {
      const flare = c.createRadialGradient(x, y, 0, x, y, 15);
      flare.addColorStop(0, "#ffffffaa");
      flare.addColorStop(1, "#ffffff00");
      rect(x - 11, y - 0.5, 22, 0.8, "#ffffff60");
      c.fillStyle = flare;
      c.fillRect(x - 15, y - 15, 30, 30);
    }
  }
  const seed = seedOf(team.id);
  for (let i = 0; i < 9100; i++) {
    const x = pick(seed, i) * 200 - 100,
      y = pick(seed, i, 1) * 85 - 42.5,
      angle = pick(seed, i, 2) * TAU;
    c.beginPath();
    c.arc(x, y, 7 + pick(seed, i, 3) * 25, angle, angle + 0.39);
    c.strokeStyle = i % 2 ? "#ffffff66" : "#6084ac11";
    c.lineWidth = 0.054;
    c.stroke();
  }
}
function floor(scene: Scene, team: Team) {
  const pos = [0, 0, 0],
    uv = [0.5, 0.5],
    tri: number[] = [];
  for (let i = 0; i <= N; i++) {
    const [x, z] = rim(i / N);
    pos.push(x, 0, z);
    uv.push(0.5 + x / 200, 0.5 - z / 85);
    if (i < N) tri.push(0, i + 2, i + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(tri);
  geometry.computeVertexNormals();
  const texture = artwork(3072, 1306, (c) => paintIce(c, team));
  scene.add(new Mesh(geometry, new MeshBasicMaterial({ map: texture })));
}
function panel(
  scene: Scene,
  dimensions: [number, number, number],
  where: [number, number, number],
  color: number,
) {
  const m = new Mesh(new BoxGeometry(...dimensions), new MeshPhongMaterial({ color }));
  m.position.set(...where);
  scene.add(m);
  return m;
}
function net(scene: Scene, end: number) {
  const group = new Group();
  group.position.x = end * 89;
  group.rotation.y = end === 1 ? 0 : Math.PI;
  const grid = artwork(128, 128, (c) => {
    c.fillStyle = "white";
    c.fillRect(0, 0, 10, 128);
    c.fillRect(0, 0, 128, 10);
  });
  grid.wrapS = grid.wrapT = RepeatWrapping;
  grid.repeat.set(26, 22);
  const weave = new MeshBasicMaterial({
    map: grid,
    transparent: true,
    side: DoubleSide,
    opacity: 0.73,
    depthWrite: false,
  });
  const post = new MeshPhongMaterial({ color: 0xe82129 });
  const bar = (a: Vector3, b: Vector3) => {
    const m = new Mesh(new CylinderGeometry(0.088, 0.088, a.distanceTo(b), 8), post);
    m.position.copy(a).lerp(b, 0.5);
    m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).normalize());
    group.add(m);
  };
  for (const side of [-3, 3]) {
    bar(new Vector3(0, 0, side), new Vector3(0, 4, side));
    bar(new Vector3(0, 4, side), new Vector3(3, 4, side));
    bar(new Vector3(0, 0.1, side), new Vector3(3, 0.1, side));
    bar(new Vector3(3, 0.1, side), new Vector3(3, 4, side));
    const wall = new Mesh(new PlaneGeometry(3, 4), weave);
    wall.position.set(1.5, 2, side);
    group.add(wall);
  }
  bar(new Vector3(0, 4, -3), new Vector3(0, 4, 3));
  for (const y of [0, 4]) bar(new Vector3(3, y, -3), new Vector3(3, y, 3));
  const roof = new Mesh(new PlaneGeometry(3, 6), weave);
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(1.5, 4, 0);
  const back = new Mesh(new PlaneGeometry(6, 4), weave);
  back.rotation.y = Math.PI / 2;
  back.position.set(3, 2, 0);
  group.add(back, roof);
  scene.add(group);
}

function ribbon(team: Team, top = false) {
  const map = artwork(4096, 128, (c) => {
    c.fillStyle = top ? "#061a30" : "#edf4fb";
    c.fillRect(0, 0, 4096, 128);
    c.font = "900 italic 59px sans-serif";
    c.textAlign = "center";
    const labels = [
      "HOCKEY DYNASTY",
      team.city.toUpperCase(),
      "NORTHLINE",
      team.name.toUpperCase(),
      "ICE  /  LIVE",
      "ARCTIC",
    ];
    for (let i = 0; i < 12; i++) {
      c.fillStyle = top ? (i % 2 ? "#75e5ff" : "#fff") : "#284970";
      if (!top && i % 3 === 0) c.fillStyle = team.primary;
      c.fillText(labels[i % labels.length], 342 * i + 171, 86, 266);
      if (i % 2 === 1) badge(c, team, 342 * i, 64, 72);
    }
  });
  map.wrapS = RepeatWrapping;
  map.repeat.x = 3;
  // Railing geometry runs from left to right as seen from the middle.
  return new MeshBasicMaterial({ map, side: BackSide });
}
export function rink(scene: Scene, teams: readonly Team[], refresh: () => void) {
  const team = teams[1];
  scene.background = new Color(0x081723);
  scene.fog = new Fog(0x163047, 126, 320);
  floor(scene, team);
  for (const side of [-1, 1]) {
    net(scene, side);
    // Player benches opposite the penalty boxes.
    panel(scene, [33, 0.4, 8], [19 * side, -0.2, -46.5], 0x203244);
    panel(scene, [33, 6, 0.6], [19 * side, 3, -50.25], 0x13273c);
    panel(scene, [32, 0.3, 1.8], [19 * side, 1.47, -45.92], 0x59657a);
    panel(scene, [12, 0.4, 6], [12 * side, -0.2, 45.6], 0x203244);
    panel(scene, [12, 4, 0.3], [12 * side, 2, 48.6], 0x234567);
    panel(scene, [11, 0.4, 1.5], [12 * side, 1.47, 47.3], 0x6c8395);
    for (const n of [6, 18]) panel(scene, [0.28, 4.2, 6], [n * side, 2.1, 45.5], 0x506983);
    for (const n of [2, 35]) panel(scene, [0.28, 4.2, 8], [n * side, 2.1, -46.5], 0x506983);
  }
  const basic = (color: number) => new MeshBasicMaterial({ color, side: DoubleSide });
  surface(scene, 0, 0.01, 0, 0.55, basic(0xf6b520));
  surface(scene, 0, 0.55, 0, 3.45, ribbon(team));
  surface(scene, 0.15, 0.51, 0.15, 3.46, new MeshBasicMaterial({ color: 0x294968 }));
  surface(scene, 0, 3.45, 0, 3.67, basic(0x265988));
  surface(scene, 0, 3.67, 0.66, 3.67, basic(0x1c344a));
  const glass = new MeshBasicMaterial({
    color: 0x92d9ff,
    transparent: true,
    opacity: 0.105,
    side: DoubleSide,
    depthWrite: false,
  });
  surface(scene, 0.33, 3.67, 0.33, 10, glass, true);
  surface(
    scene,
    0.33,
    10,
    0.33,
    10.11,
    new MeshBasicMaterial({ color: 0x75acdb, side: DoubleSide, transparent: true, opacity: 0.44 }),
    true,
  );
  for (let i = 0; i < 64; i++) {
    const [x, z] = rim(i / 64, 0.35);
    if (Math.abs(x) < 35 && z < 0) continue;
    panel(scene, [0.105, 6.37, 0.105], [x, 6.84, z], 0x668499);
  }
  surface(scene, 0.12, -0.18, 14, -0.18, basic(0x1a3048));
  const seats: SpectatorSeat[] = [];
  for (let row = 0; row < 14; row++) {
    const off = 13 + row * 3.2 + (row >= 8 ? 5 : 0),
      h = 1 + row * 1.56 + (row >= 8 ? 5 : 0);
    surface(scene, off - 1.6, h, off + 1.6, h, basic(0x0c2137));
    surface(scene, off - 1.6, h - 1.56, off - 1.6, h, basic(0x20364a));
    const n = 226 + row * 8;
    for (let j = 0; j < n; j++) {
      if (j % 19 < 2 || pick(751, j, row) < 0.08) continue;
      const [x, z] = rim((j + 0.5) / n, off);
      seats.push({ x, y: h, z, yaw: Math.atan2(-x, -z), visitors: x < 0 && z < 0 ? 0.48 : 0.11 });
    }
  }
  surface(scene, 42, 13, 42, 17, ribbon(team, true));
  surface(scene, 64, 27, 64, 35, ribbon(team, true));
  surface(scene, 64, 35, 64, 73, basic(0x0c1f32)).layers.set(1);
  panel(scene, [348, 1, 226], [0, 73, 0], 0x0b1f31).layers.set(1);
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      const bulb = panel(scene, [16, 0.7, 2], [23 * i, 61, side * 32], 0xffffff);
      bulb.layers.set(1);
      bulb.material.emissive.set(0xccf4ff);
    }
  }
  // Bench backs and seats stay put when a section rises after a goal.
  const seatMaterial = new MeshPhongMaterial({ color: 0x1f3853 });
  const backs = new InstancedMesh(new BoxGeometry(1.92, 1.97, 0.21), seatMaterial, seats.length);
  const bottoms = new InstancedMesh(new BoxGeometry(1.89, 0.28, 1.46), seatMaterial, seats.length);
  const seatPose = new Object3D();
  for (const [n, seat] of seats.entries()) {
    seatPose.rotation.set(0, seat.yaw, 0);
    seatPose.position.set(seat.x, seat.y + 1.16, seat.z);
    seatPose.updateMatrix();
    bottoms.setMatrixAt(n, seatPose.matrix);
    seatPose.position.y += 0.76;
    seatPose.translateZ(-0.69);
    seatPose.updateMatrix();
    backs.setMatrixAt(n, seatPose.matrix);
  }
  scene.add(backs, bottoms);
  const audience = spectators(seats, teams, seedOf(team.id), 3.05, {
    path: "/people/fans",
    refresh,
  });
  scene.add(audience.crowd);
  return audience;
}
