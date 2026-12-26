import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  RepeatWrapping,
  TubeGeometry,
  Vector3,
  type Scene,
} from "three";
import { artwork } from "@blipit/sports-core/stage";

// The hoop tapers toward the roof. Leave the entire 6 × 4 ft mouth unobstructed.
// u runs down one side, around the back and up the other side.
export function netPoint(u: number, high: number) {
  const theta = Math.PI * (u - 0.5);
  const shoulder = Math.cos(theta);
  const depth = 3.55 - 1.62 * high;
  const sag = Math.sin(Math.PI * high);
  return new Vector3(
    depth * Math.pow(Math.max(0, shoulder), 0.67) + 0.1 * sag * shoulder,
    0.12 + 3.88 * high,
    (3 + 0.07 * sag * shoulder) * Math.sin(theta),
  );
}

export function net(scene: Scene, end: number) {
  const group = new Group();
  group.name = "Goal cage";
  group.position.x = 89 * end;
  group.rotation.y = end === 1 ? 0 : Math.PI;
  const cord = artwork(128, 128, (c) => {
    c.lineCap = "round";
    for (const [w, color] of [
      [13, "#78939f"],
      [9, "#fcfffe"],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(128, 128);
      c.moveTo(128, 0);
      c.lineTo(0, 128);
      c.stroke();
    }
  });
  cord.wrapS = cord.wrapT = RepeatWrapping;
  cord.anisotropy = 4;
  const weave = new MeshBasicMaterial({
    map: cord,
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    opacity: 0.89,
  });
  const post = new MeshPhongMaterial({ color: 0xc81824, specular: 0xe0a6a6, shininess: 28 });
  const skirt = new MeshPhongMaterial({ color: 0xf3f6fa, side: DoubleSide });
  const point = (x: number, y: number, z: number) => new Vector3(x, y, z);
  function pipe(points: Vector3[], radius: number, mat = post) {
    const curve = new CatmullRomCurve3(points);
    group.add(
      new Mesh(new TubeGeometry(curve, points.length === 2 ? 2 : 36, radius, 10, false), mat),
    );
  }
  const n = 44;
  for (const z of [-3, 3]) pipe([point(0, 0, z), point(0, 4, z)], 0.087);
  pipe([point(0, 4, -3.06), point(0, 4, 3.06)], 0.088);
  for (const h of [0, 1]) {
    const hoop = Array.from({ length: n + 1 }, (_, i) => netPoint(i / n, h));
    pipe(hoop, h ? 0.071 : 0.115, h ? post : skirt);
  }
  pipe([netPoint(0.5, 0), netPoint(0.5, 0.45), netPoint(0.5, 1)], 0.062, skirt);
  // UVs follow accumulated hoop length to keep knots evenly spaced near the posts.
  const xyz: number[] = [],
    uv: number[] = [],
    ix: number[] = [];
  const segments = 12;
  let distance = 0;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    if (i > 0) distance += netPoint(u, 0.5).distanceTo(netPoint((i - 1) / n, 0.5));
    for (let k = 0; k <= segments + 1; k++) {
      const roof = k > segments;
      const a = netPoint(u, Math.min(1, k / segments));
      if (roof) a.x = 0;
      xyz.push(a.x, a.y, a.z);
      uv.push(roof ? a.z * 3.4 : distance * 3.4, roof ? 19.6 : (k / segments) * 13.4);
      if (i > 0 && k > 0) {
        const b = xyz.length / 3 - 1,
          c = b - segments - 2;
        ix.push(c - 1, c, b - 1, c, b, b - 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(ix);
  group.add(new Mesh(geometry, weave));
  scene.add(group);
}
