import { useEffect, useRef, useState, type ReactNode } from "react";
import { openSkating, release, shove, stepSkating } from "../../packages/engine/src/motion";
import { Rink3d } from "./Rink3d";
import { sightOf, type Sight } from "./spots";

export type Drive = { kind: string; side?: "home" | "away"; x: number; y: number };

type Props = {
  driveRef: { current: Drive };
  speedRef: { current: number };
  picture: "classic" | "3d";
  home: string;
  away: string;
  camera: "broadcast" | "center" | "goal" | "glass" | "overhead" | "reverse";
  wash: string | null;
  flash: string | null;
  lamp: -1 | 0 | 1;
  classic: (sight: Sight) => ReactNode;
};

const mark = (body: { x: number; y: number }) => ({ x: body.x, y: body.y });

/** The ice moves every frame. The scoreboard does not. */
export function LiveSheet({ driveRef, speedRef, picture, home, away, camera, wash, flash, lamp, classic }: Props) {
  const skating = useRef(openSkating());
  const sightRef = useRef<Sight>(sightOf());
  const [classicSight, setClassicSight] = useState<Sight>(() => sightOf());

  useEffect(() => {
    let frame = 0;
    let then = performance.now();
    let armed = "";
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - then) / 1000);
      then = now;
      const drive = driveRef.current;
      const target = sightOf({ x: drive.x, y: drive.y });
      const token = `${drive.kind}:${drive.x}:${drive.y}:${drive.side ?? ""}`;
      if (token !== armed) {
        if (drive.kind === "goal" || drive.kind === "shot-on-goal" || drive.kind === "missed-shot") {
          release(skating.current.puck, target.puck, drive.kind === "goal" ? 78 : 64);
        }
        if (drive.kind === "hit") {
          const hitter = drive.side === "away" ? skating.current.away[0]! : skating.current.home[0]!;
          const victim = drive.side === "away" ? skating.current.home[0]! : skating.current.away[0]!;
          shove(victim, hitter, 28);
        }
        armed = token;
      }
      stepSkating(
        skating.current,
        { puck: target.puck, home: target.home, away: target.away, officials: target.officials, speed: speedRef.current },
        dt,
      );
      const next: Sight = {
        puck: mark(skating.current.puck),
        home: skating.current.home.map(mark),
        away: skating.current.away.map(mark),
        officials: skating.current.officials.map(mark),
      };
      sightRef.current = next;
      if (picture === "classic") setClassicSight(next);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [driveRef, speedRef, picture]);

  if (picture === "3d") {
    return (
      <Rink3d
        sightRef={sightRef}
        home={home}
        away={away}
        camera={camera}
        wash={wash}
        flash={flash}
        lamp={lamp}
      />
    );
  }
  return <>{classic(classicSight)}</>;
}
