import { bench, horn, restart, runPenalties, shootout } from "./rules";
import { drop, lineUp, skate, units } from "./brains";
import { play } from "./play";
import type { Game } from "./types";
export * from "./types";
export * from "./base";
export * from "./draw";
export * from "./rules";
export function step(g: Game) {
  if (g.phase === "final") return;
  g.tick++;if(g.fight&&g.tick>=g.fight.until)g.fight=undefined;
  if (g.phase !== "play") {
    if (g.phase === "faceoff" && (!g.active[0].length || g.wait === 5)) lineUp(g);
    if (--g.wait > 0) return;
    if (g.phase === "intermission") restart(g);
    else if (g.phase === "shootout") shootout(g);
    else {
      if (g.tick <= 10) bench(g);
      lineUp(g);
      drop(g);
    }
    return;
  }
  g.clock = (Math.round(g.clock * 5) - 1) / 5;
  if (g.penalties.length) runPenalties(g);
  if (g.tick % 5 === 0) bench(g);
  units(g, 0);
  units(g, 1);
  skate(g);
  play(g);
  if (g.clock <= 0) horn(g);
}
export function simulate(g: Game) {
  while (g.phase !== "final") {
    if (g.tick > 500000) throw Error("Stalled " + g.seed);
    step(g);
  }
  return g;
}
