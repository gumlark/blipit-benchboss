import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Scene } from "three";
import type { Frame } from "@blipit/engine";
import type { Team } from "@blipit/league";
import { artwork } from "@blipit/sports-core/stage";
import { badge } from "./mark";

// A single changing canvas drives all four faces. Broadcast rigs above the catwalk
// hide the array, while the low views see the same score as the captured frame.
export function board(scene: Scene, teams: readonly Team[]) {
  let c!: CanvasRenderingContext2D;
  const face = artwork(768, 336, (ctx) => {
    c = ctx;
  });
  const cabinet = new Group();
  const panel = new MeshBasicMaterial({ map: face });
  const strut = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: number,
  ) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial({ color }));
    mesh.position.set(x, y, z);
    cabinet.add(mesh);
  };
  strut(24.4, 12, 24.4, 0, 32, 0, 0x060e18);
  for (const y of [26.4, 37.6]) strut(24.8, 0.16, 24.8, 0, y, 0, 0x38ddfb);
  for (let i = 0; i < 4; i++) {
    const yaw = (Math.PI * i) / 2;
    const screen = new Mesh(new PlaneGeometry(24, 10.5), panel);
    screen.rotation.y = yaw;
    screen.position.set(Math.sin(yaw) * 12.25, 32, Math.cos(yaw) * 12.25);
    cabinet.add(screen);
    strut(0.31, 35, 0.31, i % 2 ? 9 : -9, 55.5, i >= 2 ? 9 : -9, 0x202f41);
  }
  cabinet.position.y = -3;
  scene.add(cabinet);
  let last = "";
  return (frame: Frame, visible: boolean) => {
    cabinet.visible = visible;
    if (!visible) return;
    const seconds = Math.max(0, Math.ceil(frame.clock));
    const state = [seconds, frame.period, ...frame.score].join("/");
    if (state === last) return;
    last = state;
    c.fillStyle = "#071424";
    c.fillRect(0, 0, 768, 336);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = "#153047";
    c.fillRect(0, 0, 768, 58);
    c.fillStyle = "#70eaf4";
    c.font = "italic 900 38px sans-serif";
    c.fillText("HOCKEY DYNASTY", 384, 30);
    for (let s = 0; s < 2; s++) {
      const x = s === 0 ? 116 : 652,
        club = teams[s];
      c.fillStyle = club.primary;
      c.fillRect(x - 116, 60, 232, 8);
      badge(c, club, x, 161, 140);
      c.fillStyle = "#f2f6ff";
      c.font = "900 68px sans-serif";
      c.fillText(club.abbr, x, 282, 214);
    }
    c.font = "900 114px sans-serif";
    c.fillText(frame.score.join(" – "), 384, 145, 282);
    c.fillStyle = "#ffcf61";
    c.font = "900 66px monospace";
    c.fillText(Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"), 384, 240);
    c.fillStyle = "#86e8f4";
    c.font = "bold 39px sans-serif";
    c.fillText(frame.period < 4 ? "PERIOD " + frame.period : "OT " + (frame.period - 3), 384, 302);
    face.needsUpdate = true;
  };
}
