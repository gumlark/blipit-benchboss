import { useEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PointLight,
  Scene,
  Shape,
  SphereGeometry,
  SpotLight,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildSkater, type SkaterRole } from "./body";
import { dressFans, dressPhoto } from "./crew";
import { FACEOFFS, RINK } from "./markings";
import type { Sight } from "./spots";

const FEET = 0.3048;
const L = RINK.length * FEET;
const W = RINK.width * FEET;
const RAD = RINK.corner * FEET;

type Props = {
  sightRef: { current: Sight };
  home: string;
  away: string;
  camera: "broadcast" | "center" | "goal" | "glass" | "overhead" | "reverse";
  wash?: string | null;
  flash?: string | null;
  lamp?: -1 | 0 | 1;
};

const rounded = (width: number, height: number, radius: number) => {
  const shape = new Shape();
  const x = -width / 2;
  const y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y);
  shape.absarc(x + width - radius, y + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(x + width, y + height - radius);
  shape.absarc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(x + radius, y + height);
  shape.absarc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + radius);
  shape.absarc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5, false);
  return shape;
};

const paintIce = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 870;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const X = (feet: number) => ((feet + 100) / 200) * canvas.width;
  const Y = (feet: number) => ((feet + 42.5) / 85) * canvas.height;
  const ice = ctx.createLinearGradient(0, 0, 0, canvas.height);
  ice.addColorStop(0, "#f4f8ff");
  ice.addColorStop(0.5, "#ffffff");
  ice.addColorStop(1, "#e7f1fb");
  ctx.fillStyle = ice;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const line = (x1: number, color: string, widthFeet: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = (widthFeet / 200) * canvas.width;
    ctx.beginPath();
    ctx.moveTo(X(x1), Y(-42.5));
    ctx.lineTo(X(x1), Y(42.5));
    ctx.stroke();
  };
  line(0, "#c8102e", 1);
  line(-RINK.blue, "#0a3d91", 1);
  line(RINK.blue, "#0a3d91", 1);
  line(-RINK.goalLine, "#c8102e", 0.4);
  line(RINK.goalLine, "#c8102e", 0.4);
  const ring = (x: number, y: number, r: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(4, (0.16 / 200) * canvas.width);
    ctx.beginPath();
    ctx.arc(X(x), Y(y), (r / 200) * canvas.width, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(0, 0, RINK.centerRadius, "#0a3d91");
  ctx.fillStyle = "#0a3d91";
  ctx.beginPath();
  ctx.arc(X(0), Y(0), (0.5 / 200) * canvas.width, 0, Math.PI * 2);
  ctx.fill();
  const hashes = (x: number, y: number) => {
    ctx.strokeStyle = "#c8102e";
    ctx.lineWidth = Math.max(4, (0.16 / 200) * canvas.width);
    for (const side of [-1, 1]) {
      const edge = side * RINK.faceoffRadius;
      ctx.beginPath();
      ctx.moveTo(X(x + edge), Y(y - 3));
      ctx.lineTo(X(x + edge), Y(y + 3));
      ctx.moveTo(X(x + edge + side * 2), Y(y - 2));
      ctx.lineTo(X(x + edge + side * 2), Y(y + 2));
      ctx.stroke();
    }
  };
  for (const dot of FACEOFFS) {
    const end = Math.abs(dot.x) > RINK.blue;
    if (end) {
      ring(dot.x, dot.y, RINK.faceoffRadius, "#c8102e");
      hashes(dot.x, dot.y);
    }
    ctx.fillStyle = "#c8102e";
    ctx.beginPath();
    ctx.arc(X(dot.x), Y(dot.y), ((end ? 1 : 1) / 200) * canvas.width, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#b9d4ef";
  for (const sign of [-1, 1]) {
    const radius = (RINK.crease / 200) * canvas.width;
    ctx.beginPath();
    ctx.moveTo(X(sign * RINK.goalLine), Y(0));
    ctx.arc(
      X(sign * RINK.goalLine),
      Y(0),
      radius,
      sign > 0 ? Math.PI / 2 : -Math.PI / 2,
      sign > 0 ? -Math.PI / 2 : Math.PI / 2,
      false,
    );
    ctx.closePath();
    ctx.fill();
  }
  return canvas;
};

const net = (sign: number) => {
  const group = new Group();
  const red = new MeshStandardMaterial({ color: "#e10600", roughness: 0.4 });
  const twine = new MeshStandardMaterial({ color: "#f7f7f7", roughness: 0.45, metalness: 0.05 });
  const post = new CylinderGeometry(0.03, 0.03, 1.22, 10);
  for (const z of [-0.915, 0.915]) {
    const mesh = new Mesh(post, red);
    mesh.position.set(0, 0.61, z);
    mesh.castShadow = true;
    group.add(mesh);
  }
  const bar = new Mesh(new CylinderGeometry(0.03, 0.03, 1.83, 10), red);
  bar.rotation.x = Math.PI / 2;
  bar.position.y = 1.22;
  group.add(bar);
  for (let i = 0; i < 10; i++) {
    const down = new Mesh(new CylinderGeometry(0.006, 0.006, 1.2, 4), twine);
    down.position.set(sign * -0.08, 0.6, -0.82 + i * 0.18);
    group.add(down);
  }
  for (let i = 0; i < 6; i++) {
    const across = new Mesh(new CylinderGeometry(0.006, 0.006, 1.7, 4), twine);
    across.rotation.x = Math.PI / 2;
    across.position.set(sign * -0.08, 0.18 + i * 0.2, 0);
    group.add(across);
  }
  group.position.set(sign * RINK.goalLine * FEET, 0, 0);
  return group;
};

/** Whole sheet, as large as the screen. Tall phones look down the ice. Wide screens sit in the center stand. */
const wideStand = (camera: PerspectiveCamera) => {
  const across = camera.aspect > 0.2 ? camera.aspect : 16 / 9;
  if (across < 1) {
    camera.fov = 54;
    camera.updateProjectionMatrix();
    return { x: L / 2 + 34, y: 64, z: 0.3 };
  }
  camera.fov = 38;
  camera.updateProjectionMatrix();
  return { x: 0, y: 52, z: W / 2 + 58 };
};

const aim = (camera: PerspectiveCamera, mode: Props["camera"], puckX: number, puckZ: number, dt: number) => {
  const damp = 1 - Math.exp(-dt * 2.4);
  const go = (x: number, y: number, z: number, lookX: number, lookY: number, lookZ: number) => {
    camera.position.x += (x - camera.position.x) * damp;
    camera.position.y += (y - camera.position.y) * damp;
    camera.position.z += (z - camera.position.z) * damp;
    camera.lookAt(lookX, lookY, lookZ);
  };
  if (mode === "overhead") {
    camera.fov = 32;
    camera.updateProjectionMatrix();
    return go(0, 42, 0.2, 0, 0, 0);
  }
  if (mode === "goal") {
    camera.fov = 32;
    camera.updateProjectionMatrix();
    const end = puckX >= 0 ? 1 : -1;
    return go(end * (L / 2 + 2.4), 3.2, end * 0.6, puckX, 1, puckZ);
  }
  if (mode === "glass") {
    camera.fov = 36;
    camera.updateProjectionMatrix();
    return go(puckX * 0.65, 1.8, W / 2 + 0.4, puckX, 1, puckZ);
  }
  if (mode === "center") {
    camera.fov = 26;
    camera.updateProjectionMatrix();
    return go(puckX * 0.72, 14, W / 2 + 10, puckX, 1, puckZ * 0.35);
  }
  if (mode === "reverse") {
    camera.fov = 26;
    camera.updateProjectionMatrix();
    return go(puckX * 0.72, 14, -(W / 2 + 10), puckX, 1, puckZ * 0.35);
  }
  const stand = wideStand(camera);
  go(stand.x + puckX * 0.03, stand.y, stand.z, puckX * 0.05, 0, 0);
};

export function Rink3d({ sightRef, home, away, camera, wash = null, flash = null, lamp = 0 }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const cameraRef = useRef(camera);
  const lightsRef = useRef({ wash, flash, lamp });
  cameraRef.current = camera;
  lightsRef.current = { wash, flash, lamp };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let frame = 0;
    const phone = window.innerWidth < 900;
    const renderer = new WebGLRenderer({ antialias: !phone, powerPreference: "high-performance" });
    renderer.setPixelRatio(phone ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = !phone;
    renderer.shadowMap.type = PCFSoftShadowMap;
    const scene = new Scene();
    scene.background = new Color("#05080e");
    renderer.setClearColor("#05080e");
    const pmrem = phone ? null : new PMREMGenerator(renderer);
    if (pmrem) scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const view = new PerspectiveCamera(38, 16 / 9, 0.1, 500);
    const stand = wideStand(view);
    view.position.set(stand.x, stand.y, stand.z);
    view.lookAt(0, 0, 0);
    const resize = () => {
      const width = el.clientWidth || 640;
      const height = el.clientHeight || 560;
      renderer.setSize(width, height);
      view.aspect = width / Math.max(height, 1);
      view.updateProjectionMatrix();
    };
    resize();
    el.appendChild(renderer.domElement);
    const onLost = (event: Event) => {
      event.preventDefault();
      alive = false;
      cancelAnimationFrame(frame);
    };
    renderer.domElement.addEventListener("webglcontextlost", onLost);
    scene.add(new HemisphereLight("#d7e6f5", "#1a2433", 0.65));
    const bowls: PointLight[] = [];
    for (const x of [-16, -5, 5, 16]) {
      for (const z of [-5, 5]) {
        const bowl = new PointLight("#f7fbff", 18, 46, 2);
        bowl.position.set(x, 13, z);
        scene.add(bowl);
        const housing = new Mesh(
          new BoxGeometry(0.55, 0.12, 0.28),
          new MeshStandardMaterial({ color: "#1c2430", metalness: 0.4, roughness: 0.4 }),
        );
        housing.position.copy(bowl.position);
        scene.add(housing);
        bowls.push(bowl);
      }
    }
    const follow = new SpotLight("#fffaf2", 8, 40, Math.PI / 7, 0.4, 1);
    follow.position.set(0, 14, 0);
    follow.target.position.set(0, 0, 0);
    follow.castShadow = true;
    follow.shadow.mapSize.set(1024, 1024);
    scene.add(follow, follow.target);

    const iceMap = new CanvasTexture(paintIce());
    iceMap.colorSpace = SRGBColorSpace;
    iceMap.anisotropy = 8;
    const iceShape = rounded(L, W, RAD);
    const iceGeo = new ExtrudeGeometry(iceShape, { depth: 0.05, bevelEnabled: false });
    const pos = iceGeo.attributes.position;
    const uv = iceGeo.attributes.uv;
    if (uv) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + L / 2) / L, (pos.getY(i) + W / 2) / W);
      }
      uv.needsUpdate = true;
    }
    const ice = new Mesh(
      iceGeo,
      new MeshPhysicalMaterial({
        map: iceMap,
        roughness: 0.45,
        metalness: 0,
        clearcoat: 0.08,
        clearcoatRoughness: 0.5,
      }),
    );
    ice.rotation.x = -Math.PI / 2;
    ice.receiveShadow = true;
    scene.add(ice);

    const wall = rounded(L + 0.55, W + 0.55, RAD + 0.25);
    wall.holes.push(iceShape);
    const boards = new Mesh(
      new ExtrudeGeometry(wall, { depth: 1.08, bevelEnabled: false }),
      new MeshStandardMaterial({ color: "#f7f8fa", roughness: 0.42 }),
    );
    boards.rotation.x = -Math.PI / 2;
    boards.castShadow = true;
    boards.receiveShadow = true;
    scene.add(boards);
    const kick = new Mesh(
      new ExtrudeGeometry(wall, { depth: 0.2, bevelEnabled: false }),
      new MeshStandardMaterial({ color: "#f5c400", roughness: 0.5 }),
    );
    kick.rotation.x = -Math.PI / 2;
    scene.add(kick);
    const glassShape = rounded(L + 0.4, W + 0.4, RAD + 0.18);
    glassShape.holes.push(rounded(L - 0.02, W - 0.02, Math.max(0.2, RAD - 0.05)));
    const glass = new Mesh(
      new ExtrudeGeometry(glassShape, { depth: 1.7, bevelEnabled: false }),
      new MeshPhysicalMaterial({
        color: "#d5e8f6",
        transparent: true,
        opacity: 0.16,
        roughness: 0.04,
        metalness: 0,
        side: DoubleSide,
      }),
    );
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = 1.08;
    scene.add(glass);
    scene.add(net(-1), net(1));

    const lampMat = () => new MeshStandardMaterial({ color: "#2a0508", emissive: "#ff1d1d", emissiveIntensity: 0.15 });
    const goalLamp = (sign: number) => {
      const mesh = new Mesh(new SphereGeometry(0.22, 18, 14), lampMat());
      mesh.position.set(sign * (RINK.goalLine * FEET + 0.85), 2.15, 0);
      return mesh;
    };
    const lampNeg = goalLamp(-1);
    const lampPos = goalLamp(1);
    scene.add(lampNeg, lampPos);
    const ribbonMat = new MeshStandardMaterial({ color: "#d7f3ff", emissive: "#7ec8ff", emissiveIntensity: 0.35 });
    const strip = (width: number, depth: number, x: number, z: number) => {
      const mesh = new Mesh(new BoxGeometry(width, 0.08, depth), ribbonMat);
      mesh.position.set(x, 1.02, z);
      return mesh;
    };
    scene.add(strip(L, 0.12, 0, W / 2 + 0.15), strip(L, 0.12, 0, -(W / 2 + 0.15)), strip(0.12, W, L / 2 + 0.15, 0), strip(0.12, W, -(L / 2 + 0.15), 0));

    const seatMat = new MeshStandardMaterial({ color: "#16324a", roughness: 0.8 });
    const seats = new InstancedMesh(new BoxGeometry(0.42, 0.32, 0.4), seatMat, 240);
    const dummy = new Object3D();
    let count = 0;
    const plant = (x: number, y: number, z: number) => {
      if (count >= 240) return;
      dummy.position.set(x, y, z);
      dummy.lookAt(0, y, 0);
      dummy.updateMatrix();
      seats.setMatrixAt(count, dummy.matrix);
      count += 1;
    };
    for (let row = 0; row < 5; row++) {
      for (let i = -14; i <= 14; i++) {
        plant(i * 1.05, 1.15 + row * 0.38, W / 2 + 3.6 + row * 0.55);
        plant(i * 1.05, 1.15 + row * 0.38, -(W / 2 + 3.6 + row * 0.55));
      }
      for (let i = -6; i <= 6; i++) {
        plant(L / 2 + 2.4 + row * 0.5, 1.15 + row * 0.38, i * 0.7);
        plant(-(L / 2 + 2.4 + row * 0.5), 1.15 + row * 0.38, i * 0.7);
      }
    }
    seats.count = count;
    seats.instanceMatrix.needsUpdate = true;
    scene.add(seats);
    void renderer.compileAsync(scene, view).catch(() => undefined);

    const homeSkaters: Group[] = [];
    const awaySkaters: Group[] = [];
    const officials: Group[] = [];
    const place = (make: (color: string, role: SkaterRole) => Group) => {
      homeSkaters.forEach((body) => scene.remove(body));
      awaySkaters.forEach((body) => scene.remove(body));
      officials.forEach((body) => scene.remove(body));
      homeSkaters.length = 0;
      awaySkaters.length = 0;
      officials.length = 0;
      for (let i = 0; i < 6; i++) {
        const homeBody = make(home, i === 5 ? "goalie" : "skater");
        const awayBody = make(away, i === 5 ? "goalie" : "skater");
        scene.add(homeBody, awayBody);
        homeSkaters.push(homeBody);
        awaySkaters.push(awayBody);
      }
      for (let i = 0; i < 2; i++) {
        const ref = make("#f4f4f4", "ref");
        scene.add(ref);
        officials.push(ref);
      }
    };
    place(buildSkater);
    let alive = true;
    void dressPhoto(home, away)
      .then(async (crew) => {
        if (!alive) return;
        homeSkaters.forEach((body) => scene.remove(body));
        awaySkaters.forEach((body) => scene.remove(body));
        officials.forEach((body) => scene.remove(body));
        homeSkaters.length = 0;
        awaySkaters.length = 0;
        officials.length = 0;
        crew.home.forEach((body) => {
          scene.add(body);
          homeSkaters.push(body);
        });
        crew.away.forEach((body) => {
          scene.add(body);
          awaySkaters.push(body);
        });
        crew.officials.forEach((body) => {
          scene.add(body);
          officials.push(body);
        });
        const fans = await dressFans();
        if (!alive) return;
        let n = 0;
        const sit = (x: number, y: number, z: number) => {
          const fan = fans[n % fans.length]!.clone(true);
          fan.position.set(x, y, z);
          fan.lookAt(0, 1.4, 0);
          scene.add(fan);
          n += 1;
        };
        for (let i = -8; i <= 8; i += 4) {
          sit(i * 1.6, 2.15, W / 2 + 2.35);
          sit(i * 1.6, 2.15, -(W / 2 + 2.35));
        }
      })
      .catch(() => undefined);

    const puck = new Mesh(
      new CylinderGeometry(0.038, 0.038, 0.025, 24),
      new MeshStandardMaterial({ color: "#111111", roughness: 0.62 }),
    );
    puck.castShadow = true;
    scene.add(puck);
    const at = { x: 0, z: 0, players: [] as { x: number; z: number }[] };

    let then = performance.now();
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const sightNow = sightRef.current;
      at.x = sightNow.puck.x * FEET;
      at.z = sightNow.puck.y * FEET;
      puck.position.set(at.x, 0.03, at.z);
      const step = (groups: Group[], spots: { x: number; y: number }[]) => {
        groups.forEach((group, index) => {
          const where = spots[index];
          if (!where) return;
          const key = index + (groups === awaySkaters ? 6 : 0);
          const x = where.x * FEET;
          const z = where.y * FEET;
          const prev = at.players[key] ?? { x, z };
          at.players[key] = { x, z };
          const moving = Math.hypot(x - prev.x, z - prev.z) > 0.02;
          group.position.set(x, 0, z);
          group.lookAt(at.x, 0, at.z);
          const legs = group.userData.legs as Group[] | undefined;
          if (legs) {
            const swing = moving ? Math.sin(now / 220 + index) * (group.userData.photo ? 0.08 : 0.55) : 0;
            legs[0]!.rotation.x = swing;
            legs[1]!.rotation.x = -swing;
          }
          const stick = group.userData.stick as Object3D | undefined;
          if (stick) stick.rotation.x = Math.sin(now / 150 + index) * (moving ? 0.18 : 0.04);
        });
      };
      step(homeSkaters, sightNow.home);
      step(awaySkaters, sightNow.away);
      officials.forEach((ref, index) => {
        const where = sightNow.officials[index];
        if (!where) return;
        ref.position.set(where.x * FEET, 0, where.y * FEET);
        ref.lookAt(at.x, 0, at.z);
      });
      aim(view, cameraRef.current, at.x, at.z, dt);
      const show = lightsRef.current;
      const introOn = Boolean(show.wash);
      bowls.forEach((light) => {
        light.intensity = introOn ? 3 : 18;
      });
      follow.intensity = introOn ? 70 : show.flash ? 36 : 12;
      follow.color.set(show.wash || show.flash || "#fffaf2");
      ribbonMat.color.set(show.wash || show.flash || "#d7f3ff");
      ribbonMat.emissive.set(show.flash || show.wash || "#7ec8ff");
      ribbonMat.emissiveIntensity = show.flash ? 2.2 : introOn ? 1.5 : 0.35;
      (lampNeg.material as MeshStandardMaterial).emissiveIntensity = show.lamp === -1 ? 8 : 0.12;
      (lampPos.material as MeshStandardMaterial).emissiveIntensity = show.lamp === 1 ? 8 : 0.12;
      renderer.render(scene, view);
    };
    loop();
    const observed = new ResizeObserver(resize);
    observed.observe(el);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observed.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      pmrem?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  }, [home, away]);

  return <div ref={host} className="rink3d" data-testid="rink-3d" />;
}
