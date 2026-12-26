import * as React from "react";
import type { Team, Player } from "@blipit/league";
import { Color, Fog, Mesh, MeshPhongMaterial, PlaneGeometry, RingGeometry } from "three";
import { Faces, LookControls, Venue, lightStage, recycle } from "@blipit/sports-core/stage";
import { athlete } from "./kit";
import { limit } from "./skate";

type Props = {
  team: Team;
  player: Player;
  away: boolean;
  zoom: boolean;
  focus?: "head" | "chest" | "gloves" | "skates" | "full";
  turn?: number;
  onReset?: () => void;
  onError: (message: string) => void;
};
export function Portrait(props: Props) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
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
    lightStage(scene);
    const floor = new Mesh(
      new PlaneGeometry(90, 90),
      new MeshPhongMaterial({ color: 0x517287, shininess: 40 }),
    );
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
      angle = 0,
      scale = 1,
      last = "",
      previousArea: Props["focus"];
    const reset = () => {
      angle = 0;
      scale = 1;
      setting.current.onReset?.();
      stage.invalidate();
    };
    const controls = new LookControls(
      canvas.current!,
      "Uniform preview. Drag or use left and right arrows to turn, + and − to zoom, Home to reset.",
      {
        turnSubject: true,
        lens: () => ({ fov: camera.fov, zoom: scale }),
        onTurn: (x) => {
          angle += x * 3;
          stage.invalidate();
        },
        onZoom: (x) => {
          scale = limit(scale * x, 0.75, 1.85);
          stage.invalidate();
        },
        onHome: reset,
      },
    );
    stage.start((_time, _dt, dirty) => {
      const { team, player, away, zoom, turn, focus } = setting.current;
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
      const area = focus ?? (zoom ? "head" : "full");
      // Manual zoom belongs to this framing. A switch back to full uniform
      // must fit the entire figure, including after a close-up pinch.
      if (previousArea !== area) {
        scale = 1;
        previousArea = area;
      }
      const state = key + area + turn;
      if (!dirty && last === state) return false;
      if (!model || signature !== key) {
        if (model) {
          scene.remove(model.root);
          recycle(model.root);
        }
        model = athlete(team, player, away, faces, stage.invalidate, false, true);
        scene.add(model.root);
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
      model.root.rotation.y = (turn ?? -0.23) + angle;
      const height = model.height;
      const [aim, distance, lift] = {
        head: player.position === "G" ? [5.13, 3.9, 0.045] : [5.37, 3.35, 0.03],
        chest: [4.25, 6.45, 0.18],
        gloves: [3.29, 7.28, 0.51],
        skates: [0.98, 6.1, 1.16],
        full: [2.99, 15.75, 0.68],
      }[area];
      const goal = aim * height;
      camera.position.set(
        0,
        goal + lift,
        (distance * height * Math.max(1, 0.69 / camera.aspect)) / scale,
      );
      camera.lookAt(0, goal, 0);
      camera.updateProjectionMatrix();
      return true;
    });
    return () => {
      controls.dispose();
      faces.dispose();
      stage.dispose();
    };
  }, []);
  return (
    <canvas
      ref={canvas}
      aria-label="Player uniform preview"
      style={{ display: "block", width: "100%", height: "100%", aspectRatio: "4/5" }}
    />
  );
}
