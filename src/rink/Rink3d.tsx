import { useEffect, useRef } from "react";
import {
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderer,
  CylinderGeometry,
  BoxGeometry,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import equipmentUrl from "./assets/equipment-near.glb?url";
import peopleUrl from "./assets/people-near.glb?url";
import faceUrl from "./assets/faces/sports-male-01.glb?url";
import { sightOf } from "./spots";
import { wears } from "./kit";

const FEET = 0.3048;

type Props = {
  event?: { x?: number; y?: number };
  home: string;
  away: string;
  camera: "broadcast" | "goal" | "glass" | "overhead";
};

const cloth = (color: string, name: string) =>
  new MeshStandardMaterial({
    color: name === "jersey" || name === "collar" ? color : name === "pants" ? "#1c2430" : "#c8d0d8",
    roughness: name === "shoe" ? 0.45 : 0.8,
    metalness: 0.02,
  });

const piece = (source: Object3D, name: string, color: string) => {
  const found = source.getObjectByName(name);
  if (!found || !(found as Mesh).isMesh || !wears(name)) return null;
  const mesh = (found as Mesh).clone();
  mesh.material = cloth(color, name);
  return mesh;
};

const skater = (equip: Object3D, people: Object3D, face: Object3D, color: string) => {
  const group = new Group();
  for (const name of ["jersey", "pants", "belt", "shoe", "sock", "collar"]) {
    const mesh = piece(equip, name, color);
    if (!mesh) continue;
    group.add(mesh);
    if (name === "shoe" || name === "sock") {
      const other = mesh.clone();
      other.scale.x = -1;
      group.add(other);
    }
  }
  for (const name of ["arm", "hand", "wrist"]) {
    const mesh = piece(people, name, color);
    if (!mesh) continue;
    mesh.material = new MeshStandardMaterial({ color: "#d7b099", roughness: 0.7 });
    group.add(mesh);
    const other = mesh.clone();
    other.scale.x = -1;
    group.add(other);
  }
  const head = face.getObjectByName("near");
  if (head && (head as Mesh).isMesh) {
    const mesh = (head as Mesh).clone();
    mesh.material = new MeshStandardMaterial({ color: "#e0b89a", roughness: 0.65 });
    group.add(mesh);
  }
  const helmet = new Mesh(
    new CylinderGeometry(0.11, 0.12, 0.16, 16),
    new MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1 }),
  );
  helmet.position.set(0, 0.9, 0);
  group.add(helmet);
  const stick = new Mesh(
    new BoxGeometry(0.03, 1.15, 0.04),
    new MeshStandardMaterial({ color: "#1a1a1a", roughness: 0.5 }),
  );
  stick.position.set(0.28, 0.55, 0.12);
  stick.rotation.z = 0.35;
  group.add(stick);
  const blade = new Mesh(
    new BoxGeometry(0.22, 0.02, 0.05),
    new MeshStandardMaterial({ color: "#111", roughness: 0.4 }),
  );
  blade.position.set(0.42, 0.02, 0.16);
  group.add(blade);
  group.scale.setScalar(1.85);
  return group;
};

const aim = (camera: PerspectiveCamera, mode: Props["camera"], puckX: number, puckZ: number) => {
  if (mode === "overhead") {
    camera.position.set(0, 48, 0.1);
    camera.lookAt(0, 0, 0);
    return;
  }
  if (mode === "goal") {
    camera.position.set(32, 2.2, 0);
    camera.lookAt(puckX, 1, puckZ);
    return;
  }
  if (mode === "glass") {
    camera.position.set(puckX * 0.3, 1.6, 16);
    camera.lookAt(puckX, 1, puckZ);
    return;
  }
  camera.position.set(0, 16, 28);
  camera.lookAt(puckX * 0.4, 0, puckZ * 0.2);
};

export function Rink3d({ event, home, away, camera }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const eventRef = useRef(event);
  const cameraRef = useRef(camera);
  eventRef.current = event;
  cameraRef.current = camera;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let dead = false;
    let frame = 0;
    const renderer = new WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new Scene();
    scene.background = new Color("#07111c");
    const view = new PerspectiveCamera(38, 1, 0.1, 200);
    const resize = () => {
      const width = el.clientWidth || 640;
      const height = 420;
      renderer.setSize(width, height);
      view.aspect = width / height;
      view.updateProjectionMatrix();
    };
    resize();
    el.appendChild(renderer.domElement);
    scene.add(new HemisphereLight("#d7f4ff", "#0b1c2c", 1.2));
    const sun = new DirectionalLight("#ffffff", 1.5);
    sun.position.set(-10, 30, 12);
    scene.add(sun);

    const ice = new Mesh(
      new PlaneGeometry(61, 26),
      new MeshStandardMaterial({ color: "#e7f6ff", roughness: 0.15, metalness: 0.04 }),
    );
    ice.rotation.x = -Math.PI / 2;
    scene.add(ice);
    const puck = new Mesh(
      new CylinderGeometry(0.038, 0.038, 0.025, 24),
      new MeshStandardMaterial({ color: "#111111", roughness: 0.35, metalness: 0.2 }),
    );
    scene.add(puck);

    const homeSkaters: Group[] = [];
    const awaySkaters: Group[] = [];
    const officials: Mesh[] = [];
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    void Promise.all([loader.loadAsync(equipmentUrl), loader.loadAsync(peopleUrl), loader.loadAsync(faceUrl)]).then(
      ([equip, people, face]) => {
        if (dead) return;
        for (let i = 0; i < 6; i++) homeSkaters.push(skater(equip.scene, people.scene, face.scene, home));
        for (let i = 0; i < 6; i++) awaySkaters.push(skater(equip.scene, people.scene, face.scene, away));
        for (const group of [...homeSkaters, ...awaySkaters]) scene.add(group);
        for (let i = 0; i < 4; i++) {
          const ref = new Mesh(
            new BoxGeometry(0.45, 1.7, 0.3),
            new MeshStandardMaterial({ color: i % 2 ? "#111" : "#f4f4f4" }),
          );
          officials.push(ref);
          scene.add(ref);
        }
      },
    );

    const loop = () => {
      frame = requestAnimationFrame(loop);
      const sight = sightOf(eventRef.current);
      const x = sight.puck.x * FEET;
      const z = sight.puck.y * FEET;
      puck.position.set(x, 0.03, z);
      homeSkaters.forEach((group, index) => {
        const spot = sight.home[index];
        if (!spot) return;
        group.position.set(spot.x * FEET, 0, spot.y * FEET);
        group.lookAt(x, 0, z);
      });
      awaySkaters.forEach((group, index) => {
        const spot = sight.away[index];
        if (!spot) return;
        group.position.set(spot.x * FEET, 0, spot.y * FEET);
        group.lookAt(x, 0, z);
      });
      officials.forEach((ref, index) => {
        const spot = sight.officials[index];
        if (!spot) return;
        ref.position.set(spot.x * FEET, 0.85, spot.y * FEET);
      });
      aim(view, cameraRef.current, x, z);
      renderer.render(scene, view);
    };
    loop();
    const observed = new ResizeObserver(resize);
    observed.observe(el);
    return () => {
      dead = true;
      cancelAnimationFrame(frame);
      observed.disconnect();
      renderer.dispose();
      if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
    };
  }, [home, away]);

  return <div ref={host} className="rink3d" data-testid="rink-3d" />;
}
