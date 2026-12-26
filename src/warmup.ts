import type { Frame, Actor } from "@blipit/engine";

const chapters = ["welcome", "goalies", "away", "home", "handoff"] as const;
export type IntroStep = (typeof chapters)[number];
const timing = {
  real: [40, 35, 55, 55, 23],
  brief: [20, 25, 28, 28, 10],
  quick: [5, 6, 9, 9, 6],
} as const;
export type Tempo = keyof typeof timing;
export function introPoint(beat: number, tempo: Tempo) {
  const times = timing[tempo];
  let left = beat;
  for (let i = 0; i < times.length; i++) {
    if (left < times[i]) return { step: chapters[i], fraction: left / times[i] };
    left -= times[i];
  }
  return undefined;
}
export function eligible(
  g: { tick: number; period: number; phase: string; prompt: string },
  view: string,
  mode: string,
) {
  return (
    !g.tick &&
    g.period === 1 &&
    g.phase === "faceoff" &&
    !g.prompt &&
    (view === "Radio" || view === "3D") &&
    mode !== "Instant"
  );
}
type Vec = [number, number, number];
type Shot = { eye: Vec; target: Vec; fov: number; cut: string };
export const keeper = (a: Actor) => a.slot >= 18;
export function warmupFrame(base: Frame, beat: number, reduce: boolean): Frame {
  const t = beat / 5;
  if (reduce) return base;
  // Each team shares one end. Tangents to the two mirrored circuits feed
  // the ordinary skate rig, independent of the upcoming draw and game clock.
  const skaters = [0, 0];
  const players = base.players.map((a) => {
    const d = a.side ? 1 : -1;
    if (keeper(a)) {
      const p = t * 1.28 + a.side;
      return {
        ...a,
        x: 84 * d,
        y: 1.8 * Math.sin(p),
        vx: 0,
        vy: 2.304 * Math.cos(p),
        action: "guard",
      };
    }
    const j = skaters[a.side]++;
    const phase = (2 * Math.PI * j) / 5 + 0.62 * t;
    return {
      ...a,
      x: d * (42 + 27 * Math.cos(phase)),
      y: d * 19 * Math.sin(phase),
      vx: -d * 16.74 * Math.sin(phase),
      vy: d * 11.78 * Math.cos(phase),
      action: "skate",
    };
  });
  return { ...base, tick: beat + 1, phase: "play", event: "", players };
}
export function introShot(f: Frame, step: IntroStep, fraction: number): Shot | undefined {
  if (step === "welcome")
    return {
      eye: [-18 + fraction * 32, 43 - 7 * fraction, 88],
      target: [0, 4, 0],
      fov: 49,
      cut: step,
    };
  if (step === "handoff") return { eye: [0, 19, 33], target: [0, 1, 0], fov: 42, cut: step };
  const goalkeeper = step === "goalies";
  const side = goalkeeper ? Number(fraction >= 0.5) : Number(step === "home");
  const group = f.players.filter((p) => p.side === side && keeper(p) === goalkeeper);
  const index = goalkeeper ? 0 : Math.min(group.length - 1, Math.floor(fraction * group.length));
  const a = group[index];
  if (!a) return;
  const cut = step + "-" + a.i;
  const d = side ? 1 : -1;
  if (goalkeeper) return { eye: [a.x - d * 16, 5.2, 8], target: [a.x, 3.1, 0], fov: 35, cut };
  // A tracking camera ahead of the next skater holds the same screen side
  // for their entire segment. Never flip axes halfway through a close-up.
  const heading = Math.hypot(a.vx, a.vy) || 1;
  const dx = a.vx / heading,
    dy = a.vy / heading;
  return {
    eye: [a.x + dx * 15 - dy * 7, 5.5, a.y + dy * 15 + dx * 7],
    target: [a.x, 3.2, a.y],
    fov: 38,
    cut,
  };
}
