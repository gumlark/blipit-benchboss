import type { GameEvent } from "@blipit/engine";
export const draw: GameEvent = {
  tick: 12,
  period: 2,
  clock: 212,
  score: [1, 1],
  kind: "faceoff",
  player: 3,
  other: 20,
  side: 0,
  text: "",
  x: 0,
  y: 0,
};
export const goal: GameEvent = { ...draw, tick: 22, kind: "goal", score: [2, 1], x: -89 };
