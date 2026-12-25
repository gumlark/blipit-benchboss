import type { Spot } from "./spots";

/** How long a line stays on screen, so the call can be read and the puck can arrive. */
export const paceMs = (kind: string): number => {
  if (kind === "team-intro") return 7000;
  if (kind === "goal" || kind === "game-end") return 5600;
  if (kind === "penalty" || kind === "fight") return 4200;
  if (kind === "period-start" || kind === "period-end") return 3200;
  if (kind === "shot-on-goal") return 2800;
  if (kind === "line-change" || kind === "goalie-pull" || kind === "injury") return 2600;
  if (kind === "faceoff") return 2200;
  if (kind === "hit") return 2000;
  return 2400;
};

const wobble = (n: number) => ((n * 17) % 21) - 10;

/**
 * Where the play is, in feet. Center ice is 0,0.
 * Home defends the negative end, so the away club attacks that way.
 */
export const placeOf = (
  event: { k?: string; side?: "home" | "away" } | undefined,
  n: number,
): Spot => {
  const into = event?.side === "away" ? -1 : 1;
  const kind = event?.k ?? "faceoff";
  if (kind === "period-start" || kind === "period-end" || kind === "game-end") return { x: 0, y: 0 };
  if (kind === "faceoff") return n % 4 === 0 ? { x: 0, y: 0 } : { x: into * 69, y: n % 2 ? 22 : -22 };
  if (kind === "goal" || kind === "shot-on-goal") return { x: into * (76 + (n % 8)), y: wobble(n) * 0.5 };
  if (kind === "missed-shot") return { x: into * 82, y: n % 2 ? 30 : -30 };
  if (kind === "blocked-shot") return { x: into * 46, y: wobble(n) };
  if (kind === "hit") return { x: Math.max(-70, Math.min(70, into * (8 + (n % 36)))), y: n % 2 ? 38 : -38 };
  if (kind === "penalty") return { x: into * 18, y: 36 };
  if (kind === "line-change") return { x: into * 36, y: 0 };
  if (kind === "goalie-pull") return { x: into * 74, y: 4 };
  if (kind === "fight") return { x: Math.max(-20, Math.min(20, into * 8)), y: n % 2 ? 36 : -36 };
  if (kind === "injury") return { x: into * 28, y: 18 };
  return { x: ((n * 13) % 60) - 30, y: ((n * 5) % 24) - 12 };
};
