import * as React from "react";
import type { Team, Player } from "@blipit/league";
import { Color, Fog, Mesh, MeshPhongMaterial, PlaneGeometry, RingGeometry } from "three";
import { Faces, Venue, lightStage, recycle } from "@blipit/sports-core/stage";
import { athlete } from "./kit";

type Props = {
  team: Team;
  player: Player;
  away: boolean;
  surface: React.HTMLAttributes<HTMLElement> & { ref: React.RefCallback<HTMLElement> };
  focus:
    | "head"
    | "chest"
    | "gloves"
    | "skates"
    | "full"
    | "catcher"
    | "blocker"
    | "blade"
    | "grip"
    | "curve";
  turn: number;
  scale: number;
  onError: (message: string) => void;
};
export function Portrait(props: Props) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const { ref, style, ...surface } = props.surface;
  const bind = React.useCallback(
    (node: HTMLCanvasElement | null) => {
      canvas.current = node;
      return ref(node);
    },
    [ref],
  );
  const setting = React.useRef(props);
  setting.current = props;
  React.useEffect(() => {
    let stage: Venue;
    try {
      stage = new Venue(canvas.current!, (msg) => setting.current.onError(msg));
    } catch (error) {
      setting.current.onError(String(error));
      return;
    }
    const { scene, camera } = stage;
    scene.background = new Color(0x142b42);
    scene.fog = new Fog(0x142b42, 15, 38);
    stage.setQuality("High");
    camera.fov = 31;
    // Match the editor's studio lighting to the figure (world units are feet).
    const { key, fill, rim } = lightStage(scene, 0xd9eeff);
    stage.renderer.shadowMap.enabled = true;
    key.position.set(-4, 9, 6);
    key.intensity = 2.25;
    key.castShadow = true;
    key.target.position.set(0, 3, 0);
    scene.add(key.target);
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 19 });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.018;
    fill.intensity = 1.8;
    rim.intensity = 1.65;
    const floor = new Mesh(
      new PlaneGeometry(90, 90),
      new MeshPhongMaterial({ color: 0x8eabbd, shininess: 65 }),
    );
    floor.receiveShadow = true;
    floor.rotation.x = -Math.PI / 2;
    const line = new Mesh(
      new RingGeometry(2.75, 2.81, 64),
      new MeshPhongMaterial({ color: 0xe9fbff }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.y = 0.01;
    scene.add(floor, line);
    const faces = new Faces();
    let model: ReturnType<typeof athlete> | undefined,
      signature = "",
      last = "";
    stage.start((_time, _dt, dirty) => {
      const { team, player, away, scale, turn, focus } = setting.current;
      const key = JSON.stringify([
        team.crest,
        team.primary,
        team.secondary,
        team.home,
        team.away,
        team.stripes,
        team.abbr,
        team.city,
        team.name,
        team.front,
        team.sleeves,
        player,
        away,
      ]);
      const state = key + focus + "/" + turn + "/" + scale;
      if (!dirty && last === state) return false;
      if (!model || signature !== key) {
        if (model) {
          scene.remove(model.root);
          recycle(model.root);
        }
        model = athlete(team, player, away, faces, stage.invalidate, false, true);
        scene.add(model.root);
        model.root.traverse((node) => {
          if (node instanceof Mesh && !node.material.transparent) {
            node.castShadow = true;
            node.receiveShadow = true;
          }
        });
        model.pose({
          aim: 0,
          t: 0,
          pace: 0,
          yaw: 0,
          edge: 0,
          swing: 0,
          hand: player.hand,
          goalie: player.position === "G",
          official: false,
          butterfly: 0,
          check: 0,
          pose: true,
        });
        signature = key;
      }
      last = state;
      model.root.rotation.y = turn;
      const height = model.height;
      const keeper = player.position === "G";
      const side = player.hand === "L" ? 1 : -1;
      // Follow the equipment through a turn, including the opposite blocker
      // on full-right goalies. Positions are relative to a six-foot player.
      const [aim, distance, lift, x = 0, z = 0] = {
        head: player.position === "G" ? [5.13, 3.9, 0.045] : [5.37, 3.35, 0.03],
        chest: [4.25, 6.45, 0.18],
        gloves: keeper ? [3.44, 13.9, 0.42, 0, 1.2] : [3.38, 5.9, 0.35, -side * 0.42, 1.45],
        catcher: [3.93, 5.5, 0.24, side * 1.56, 1.32],
        blocker: [3.4, 6.5, 0.26, -side * 1.18, 1.48],
        grip: [3.8, 3.8, 0.68, -side * 0.74, 1.36],
        curve: [0.135, 0.65, keeper ? 4.45 : 3.95, keeper ? 0 : side * 2.37, keeper ? 2.54 : 2.39],
        blade: [0.26, keeper ? 7.2 : 6.9, 0.48, keeper ? 0 : side * 2.37, keeper ? 2.54 : 2.32],
        skates: keeper ? [1.24, 11.6, 1.12, 0, 0.55] : [0.98, 7.8, 1.16, 0, 0.25],
        full: [camera.aspect > 1.15 ? 2.61 : 2.77, 15.75, 0.68, keeper ? 0 : side * 0.24, 0.28],
      }[focus];
      const goal = aim * height;
      const center = (x * Math.cos(turn) + z * Math.sin(turn)) * height;
      const depth =
        focus === "grip" || focus === "curve" || (focus === "gloves" && !keeper)
          ? (z * Math.cos(turn) - x * Math.sin(turn)) * height
          : 0;
      camera.position.set(
        center,
        goal + (lift * height) / scale,
        depth + (distance * height * Math.max(1, 0.69 / camera.aspect)) / scale,
      );
      camera.lookAt(center, goal, depth);
      camera.updateProjectionMatrix();
      return true;
    });
    return () => {
      key.shadow.dispose();
      faces.dispose();
      stage.dispose();
    };
  }, []);
  return (
    <canvas
      {...surface}
      aria-description={
        (surface["aria-description"] ? surface["aria-description"] + " " : "") +
        (props.focus === "curve"
          ? props.player.position === "G"
            ? "Overhead view of the shallow goalie blade curve. "
            : "Overhead view of the toe curling toward the forehand. "
          : "") +
        (props.player.position === "G"
          ? "Goalie with a " +
            (props.player.hand === "L" ? "left" : "right") +
            " catcher and opposite blocker holding the stick."
          : props.player.hand === "L"
            ? "Left shot, right hand over the knob and left hand under the shaft."
            : "Right shot, left hand over the knob and right hand under the shaft.")
      }
      ref={bind}
      style={{ ...style, display: "block", width: "100%", height: "100%", aspectRatio: "4/5" }}
    />
  );
}
