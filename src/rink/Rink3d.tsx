import { useEffect, useRef } from "react";
import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  Shape,
  SphereGeometry,
  SpotLight,
  WebGLRenderer,
  BoxGeometry,
} from "three";
import { FACEOFFS, RINK } from "./markings";
import { sightOf } from "./spots";

const FEET = 0.3048;
const L = RINK.length * FEET;
const W = RINK.width * FEET;
const RAD = RINK.corner * FEET;

type Props = {
  spot: { x: number; y: number };
  home: string;
  away: string;
  camera: "broadcast" | "goal" | "glass" | "overhead";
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
  canvas.width = 2000;
  canvas.height = 850;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const X = (feet: number) => ((feet + 100) / 200) * canvas.width;
  const Y = (feet: number) => ((feet + 42.5) / 85) * canvas.height;
  ctx.fillStyle = "#f7fbff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const line = (x1: number, color: string, widthFeet: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = (widthFeet / 200) * canvas.width;
    ctx.beginPath();
    ctx.moveTo(X(x1), Y(-42.5));
    ctx.lineTo(X(x1), Y(42.5));
    ctx.stroke();
  };
  line(0, "#d10a0a", 1);
  line(-RINK.blue, "#0a3d91", 1);
  line(RINK.blue, "#0a3d91", 1);
  line(-RINK.goalLine, "#d10a0a", 0.25);
  line(RINK.goalLine, "#d10a0a", 0.25);
  const ring = (x: number, y: number, r: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(X(x), Y(y), (r / 200) * canvas.width, 0, Math.PI * 2);
    ctx.stroke();
  };
  ring(0, 0, RINK.centerRadius, "#0a3d91");
  for (const dot of FACEOFFS) {
    if (Math.abs(dot.x) > RINK.blue) ring(dot.x, dot.y, RINK.faceoffRadius, "#d10a0a");
    ctx.fillStyle = "#d10a0a";
    ctx.beginPath();
    ctx.arc(X(dot.x), Y(dot.y), 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#d10a0a";
  ctx.lineWidth = 5;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(X(sign * RINK.goalLine), Y(0), (RINK.crease / 200) * canvas.width, sign > 0 ? Math.PI / 2 : -Math.PI / 2, sign > 0 ? -Math.PI / 2 : Math.PI / 2, sign > 0);
    ctx.stroke();
  }
  return canvas;
};

const skater = (color: string) => {
  const group = new Group();
  const cloth = new MeshStandardMaterial({ color, roughness: 0.6 });
  const torso = new Mesh(new BoxGeometry(0.55, 0.7, 0.32), cloth);
  torso.position.y = 1.15;
  const helmet = new Mesh(new SphereGeometry(0.2, 16, 12), cloth);
  helmet.position.y = 1.65;
  const legL = new Mesh(new BoxGeometry(0.16, 0.7, 0.2), new MeshStandardMaterial({ color: "#1c2430" }));
  const legR = legL.clone();
  legL.position.set(-0.14, 0.4, 0);
  legR.position.set(0.14, 0.4, 0);
  const stick = new Mesh(new BoxGeometry(0.04, 1.15, 0.04), new MeshStandardMaterial({ color: "#161616" }));
  stick.position.set(0.38, 0.6, 0.15);
  stick.rotation.z = 0.4;
  group.add(torso, helmet, legL, legR, stick);
  return group;
};

const net = (sign: number) => {
  const group = new Group();
  const red = new MeshStandardMaterial({ color: "#c8102e" });
  const post = new CylinderGeometry(0.04, 0.04, 1.22, 8);
  for (const z of [-0.91, 0.91]) {
    const mesh = new Mesh(post, red);
    mesh.position.set(0, 0.61, z);
    group.add(mesh);
  }
  const bar = new Mesh(new BoxGeometry(0.08, 0.08, 1.83), red);
  bar.position.y = 1.22;
  group.add(bar);
  const mesh = new Mesh(
    new BoxGeometry(0.9, 1.15, 1.75),
    new MeshStandardMaterial({ color: "#f2f2f2", transparent: true, opacity: 0.28 }),
  );
  mesh.position.set(sign * -0.4, 0.58, 0);
  group.add(mesh);
  group.position.set(sign * RINK.goalLine * FEET, 0, 0);
  return group;
};

const aim = (camera: PerspectiveCamera, mode: Props["camera"], puckX: number, puckZ: number) => {
  if (mode === "overhead") {
    camera.position.set(0, 55, 0.2);
    camera.lookAt(0, 0, 0);
    return;
  }
  if (mode === "goal") {
    camera.position.set(34, 3, 0);
    camera.lookAt(puckX, 1, puckZ);
    return;
  }
  if (mode === "glass") {
    camera.position.set(puckX * 0.25, 2.2, 18);
    camera.lookAt(puckX, 1, puckZ);
    return;
  }
  camera.position.set(0, 28, 36);
  camera.lookAt(0, 0, 0);
};

export function Rink3d({ spot, home, away, camera, wash = null, flash = null, lamp = 0 }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const spotRef = useRef(spot);
  const cameraRef = useRef(camera);
  const lightsRef = useRef({ wash, flash, lamp });
  spotRef.current = spot;
  cameraRef.current = camera;
  lightsRef.current = { wash, flash, lamp };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let frame = 0;
    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new Scene();
    scene.background = new Color("#07111c");
    const view = new PerspectiveCamera(42, 1, 0.1, 300);
    const resize = () => {
      const width = el.clientWidth || 640;
      renderer.setSize(width, 460);
      view.aspect = width / 460;
      view.updateProjectionMatrix();
    };
    resize();
    el.appendChild(renderer.domElement);
    scene.add(new HemisphereLight("#e7f4ff", "#102033", 0.35));
    const bowls: PointLight[] = [];
    for (const x of [-16, -5, 5, 16]) {
      for (const z of [-5, 5]) {
        const bowl = new PointLight("#f7fbff", 26, 48, 2);
        bowl.position.set(x, 14, z);
        scene.add(bowl);
        bowls.push(bowl);
      }
    }
    const follow = new SpotLight("#fffaf2", 8, 40, Math.PI / 6, 0.35, 1);
    follow.position.set(0, 16, 0);
    follow.target.position.set(0, 0, 0);
    scene.add(follow, follow.target);

    const iceShape = rounded(L, W, RAD);
    const ice = new Mesh(
      new ExtrudeGeometry(iceShape, { depth: 0.04, bevelEnabled: false }),
      new MeshStandardMaterial({ map: new CanvasTexture(paintIce()), roughness: 0.18, metalness: 0.05 }),
    );
    ice.rotation.x = -Math.PI / 2;
    scene.add(ice);

    const wall = rounded(L + 0.5, W + 0.5, RAD + 0.2);
    wall.holes.push(iceShape);
    const boards = new Mesh(
      new ExtrudeGeometry(wall, { depth: 1.05, bevelEnabled: false }),
      new MeshStandardMaterial({ color: "#f4f7fb", roughness: 0.45 }),
    );
    boards.rotation.x = -Math.PI / 2;
    scene.add(boards);
    const glassShape = rounded(L + 0.35, W + 0.35, RAD + 0.15);
    glassShape.holes.push(rounded(L - 0.05, W - 0.05, RAD - 0.05));
    const glass = new Mesh(
      new ExtrudeGeometry(glassShape, { depth: 1.5, bevelEnabled: false }),
      new MeshPhysicalMaterial({ color: "#d7f3ff", transparent: true, opacity: 0.14, roughness: 0.05, side: DoubleSide }),
    );
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = 1.05;
    scene.add(glass);
    scene.add(net(-1), net(1));
    const lampMat = () =>
      new MeshStandardMaterial({ color: "#2a0508", emissive: "#ff1d1d", emissiveIntensity: 0.15 });
    const goalLamp = (sign: number) => {
      const mesh = new Mesh(new SphereGeometry(0.28, 16, 12), lampMat());
      mesh.position.set(sign * (RINK.goalLine * FEET + 0.7), 1.45, 0);
      return mesh;
    };
    const lampNeg = goalLamp(-1);
    const lampPos = goalLamp(1);
    scene.add(lampNeg, lampPos);
    const ribbonMat = new MeshStandardMaterial({
      color: "#d7f3ff",
      emissive: "#7ec8ff",
      emissiveIntensity: 0.35,
    });
    const strip = (width: number, depth: number, x: number, z: number) => {
      const mesh = new Mesh(new BoxGeometry(width, 0.07, depth), ribbonMat);
      mesh.position.set(x, 2.45, z);
      return mesh;
    };
    scene.add(strip(L, 0.1, 0, W / 2), strip(L, 0.1, 0, -W / 2), strip(0.1, W, L / 2, 0), strip(0.1, W, -L / 2, 0));

    const seatMat = new MeshStandardMaterial({ color: "#102033", roughness: 0.8 });
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2;
      const row = new Mesh(new BoxGeometry(3.2, 0.8, 1.1), seatMat);
      row.position.set(Math.cos(angle) * (L / 2 + 4), 1.4, Math.sin(angle) * (W / 2 + 4));
      row.lookAt(0, 1.4, 0);
      scene.add(row);
    }
    const stripe = new MeshStandardMaterial({ color: "#f4f4f4" });
    const officials = Array.from({ length: 4 }, (_, index) => {
      const ref = new Mesh(new BoxGeometry(0.45, 1.75, 0.32), index % 2 ? stripe : new MeshStandardMaterial({ color: "#111" }));
      scene.add(ref);
      return ref;
    });

    const homeSkaters = Array.from({ length: 6 }, () => skater(home));
    const awaySkaters = Array.from({ length: 6 }, () => skater(away));
    for (const group of [...homeSkaters, ...awaySkaters]) scene.add(group);
    const puck = new Mesh(
      new CylinderGeometry(0.076, 0.076, 0.025, 24),
      new MeshStandardMaterial({ color: "#111", roughness: 0.4 }),
    );
    scene.add(puck);
    const at = { x: 0, z: 0, players: [] as { x: number; z: number }[] };

    let then = performance.now();
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const sight = sightOf(spotRef.current);
      const glide = (cur: number, next: number) => cur + (next - cur) * (1 - Math.exp(-dt * 2.4));
      at.x = glide(at.x, sight.puck.x * FEET);
      at.z = glide(at.z, sight.puck.y * FEET);
      puck.position.set(at.x, 0.08, at.z);
      const step = (groups: Group[], spots: { x: number; y: number }[]) => {
        groups.forEach((group, index) => {
          const spot = spots[index];
          if (!spot) return;
          const key = index + (groups === awaySkaters ? 6 : 0);
          const prev = at.players[key] ?? { x: spot.x * FEET, z: spot.y * FEET };
          const x = glide(prev.x, spot.x * FEET);
          const z = glide(prev.z, spot.y * FEET);
          at.players[key] = { x, z };
          const moving = Math.hypot(spot.x * FEET - x, spot.y * FEET - z) > 0.05;
          group.position.set(x, moving ? Math.abs(Math.sin(now / 90 + index)) * 0.06 : 0, z);
          group.lookAt(at.x, 0, at.z);
        });
      };
      step(homeSkaters, sight.home);
      step(awaySkaters, sight.away);
      officials.forEach((ref, index) => {
        const spot = sight.officials[index];
        if (!spot) return;
        ref.position.set(spot.x * FEET, 0.9, spot.y * FEET);
      });
      aim(view, cameraRef.current, at.x, at.z);
      const show = lightsRef.current;
      const introOn = Boolean(show.wash);
      bowls.forEach((light) => {
        light.intensity = introOn ? 4 : 26;
      });
      follow.intensity = introOn ? 90 : show.flash ? 40 : 10;
      follow.color.set(show.wash || show.flash || "#fffaf2");
      ribbonMat.color.set(show.wash || show.flash || "#d7f3ff");
      ribbonMat.emissive.set(show.flash || show.wash || "#7ec8ff");
      ribbonMat.emissiveIntensity = show.flash ? 2.2 : introOn ? 1.5 : 0.35;
      const neg = lampNeg.material as MeshStandardMaterial;
      const pos = lampPos.material as MeshStandardMaterial;
      neg.emissiveIntensity = show.lamp === -1 ? 8 : 0.12;
      pos.emissiveIntensity = show.lamp === 1 ? 8 : 0.12;
      renderer.render(scene, view);
    };
    loop();
    const observed = new ResizeObserver(resize);
    observed.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observed.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  }, [home, away]);

  return <div ref={host} className="rink3d" data-testid="rink-3d" />;
}
