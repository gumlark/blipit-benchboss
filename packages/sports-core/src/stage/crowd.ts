import {
  Color,
  Group,
  InstancedMesh,
  MeshLambertMaterial,
  Object3D,
  SphereGeometry,
  CylinderGeometry,
  type BufferGeometry,
  type PerspectiveCamera,
} from "three";
import { fillSeats, loadFans } from "./spectators";
import { choose, pick } from "./scenery";

export type SpectatorSeat = { x: number; y: number; z: number; yaw: number; visitors: number };
type Colors = { primary: string; secondary: string };
// Adapted from Legends ballpark/crowd/people.ts. Travelling fans cluster together.
// The adapter decides where the seats actually are, and which blocks have more visitors.
const casual = [
  "#e4e2dc",
  "#d8d6d0",
  "#1d2026",
  "#24272d",
  "#17191d",
  "#22304a",
  "#2a3a58",
  "#4a5a70",
  "#6f8199",
  "#8f9296",
  "#5c5f63",
  "#3f4238",
  "#5a2a2c",
  "#33493d",
  "#a89a80",
  "#6b5a48",
  "#8fa3b8",
  "#b9663c",
  "#7d3b52",
  "#c9a94e",
];
export function spectators(
  seats: SpectatorSeat[],
  teams: readonly Colors[],
  seed: number,
  scale: number,
  assets?: { path: string; refresh: () => void },
) {
  const crowd = new Group(),
    dummy = new Object3D();
  const bunches = Array.from({ length: 8 }, () => new Group());
  for (const group of bunches) crowd.add(group);
  const fans = seats.map((seat, i) => {
    const p = (channel: number) => pick(seed, i, channel);
    const side = pick(seed, i >> 1, 30) < seat.visitors ? 0 : 1;
    const team = teams[side];
    const loyal = p(40) < (side === 0 ? 0.6 : 0.46);
    const shirt = new Color(
      loyal ? (p(44) < 0.3 ? "#eeebe4" : team.primary) : choose(casual, p(41)),
    ).multiplyScalar(0.36 + p(46) * 0.36);
    const cap = loyal ? (p(47) < 0.8 ? team.primary : team.secondary) : choose(casual, p(48));
    const skin = choose([0xe8ae85, 0x884632, 0xe9c0a2, 0xd7946f, 0x6d483b], p(7));
    return {
      seat,
      shirt,
      cap,
      skin,
      h: scale * (0.88 + 0.22 * p(3)),
      cohort: side * 4 + Math.floor(p(12) * 4),
    };
  });
  for (const [i, group] of bunches.entries()) {
    const inBlock = fans.filter((f) => f.cohort === i);
    const part = (
      geometry: BufferGeometry,
      height: number,
      offset: number,
      color: "shirt" | "skin" | "cap",
    ) => {
      const mesh = new InstancedMesh(geometry, new MeshLambertMaterial(), inBlock.length);
      for (const [n, fan] of inBlock.entries()) {
        const { x, y, z, yaw } = fan.seat;
        dummy.position.set(
          x + Math.cos(yaw) * offset * fan.h,
          y + height * fan.h,
          z - Math.sin(yaw) * offset * fan.h,
        );
        dummy.scale.setScalar(fan.h);
        dummy.rotation.set(0, yaw, offset * 0.3);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        mesh.setColorAt(n, new Color(fan[color]));
      }
      group.add(mesh);
    };
    part(new CylinderGeometry(0.265, 0.22, 0.595, 7).scale(1, 1, 0.73), 0.701, 0, "shirt");
    part(new SphereGeometry(0.148, 7, 5).scale(0.91, 1.15, 1), 1.136, 0, "skin");
    part(
      new SphereGeometry(0.156, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.79, 1.03),
      1.182,
      0,
      "cap",
    );
    for (const d of [-1, 1])
      part(new CylinderGeometry(0.09, 0.072, 0.44, 6), 0.717, 0.26 * d, "shirt");
  }
  let detailed: ReturnType<typeof fillSeats> | undefined;
  let disposed = false;
  if (assets)
    void loadFans(assets.path)
      .then((build) => {
        if (disposed) return;
        detailed = fillSeats(fans, seed, build);
        for (const g of bunches) g.visible = false;
        crowd.add(detailed.crowd);
        assets.refresh();
      })
      .catch(() => {
        /* Retain lightweight spectators if the optional download is unavailable. */
      });
  return {
    detail(preferRich: boolean, camera: PerspectiveCamera) {
      if (detailed) {
        detailed.detail(preferRich, camera);
      }
    },
    dispose() {
      detailed?.dispose();
      disposed = true;
    },
    crowd,
    react(time: number, age: number, side: number, action = -1, teamIndex = 0, follow = 0) {
      if (detailed?.crowd.visible) {
        detailed.react(time, age, side, action, teamIndex, follow);
        return;
      }
      for (const [i, g] of bunches.entries()) {
        const lag = i % 4,
          seconds = age - lag * 0.12;
        const cheering =
          seconds > 0 && i >> 2 === side
            ? Math.max(0, Math.min(1, seconds * 6, (5 - seconds) * 0.9))
            : 0;
        g.position.y =
          scale *
          (0.023 * Math.sin(time * 2 + i * 2.3) + cheering * (0.43 + 0.11 * Math.sin(seconds * 7)));
        for (let j = 3; j < 5; j++) g.children[j].position.y = 0.566 * scale * cheering;
      }
    },
  };
}
