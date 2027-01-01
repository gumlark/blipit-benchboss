import {
  budget,
  cap,
  coreSkills,
  faceOptions,
  positions,
  skills,
  type Player,
} from "@blipit/league";

export function editablePlayer(p: Player) {
  const text = (v: unknown) => typeof v === "string";
  const color = (v: unknown) => typeof v === "string" && /^#[\da-f]{6}$/i.test(v);
  const inRange = (n: number, min: number, max: number) =>
    Number.isInteger(n) && n >= min && n <= max;

  return (
    p &&
    text(p.id) &&
    p.id.length > 0 &&
    text(p.name) &&
    positions.includes(p.position) &&
    ["L", "R"].includes(p.hand) &&
    inRange(p.number, -1, 99) &&
    inRange(p.height, 65, 82) &&
    inRange(p.build, 1, 5) &&
    inRange(p.muscle === undefined ? 3 : p.muscle, 1, 5) &&
    inRange(p.face, 0, faceOptions.length - 1) &&
    inRange(p.aggression, 0, 100) &&
    inRange(p.creativity, 0, 100) &&
    typeof p.visor === "boolean" &&
    typeof p.locked === "boolean" &&
    [p.skin, p.hair, p.tape].every(color) &&
    [p.helmet, p.gloves, p.stick, p.pads, p.skateLaces].every((v) => v === undefined || color(v)) &&
    skills.every((k) => inRange(p[k], 1, cap))
  );
}

const format = "bench-boss-player-v1";
const optional = ["helmet", "gloves", "stick", "pads", "skateLaces", "muscle"] as const;
const keys = [
  "name",
  "number",
  "position",
  "hand",
  "skin",
  "hair",
  "height",
  "build",
  "face",
  "visor",
  "tape",
  "aggression",
  "creativity",
  ...skills,
  ...optional,
] as const;
export function portable(p: Player) {
  return (
    editablePlayer(p) &&
    !!p.name.trim() &&
    p.name.length <= 42 &&
    p.number >= 0 &&
    coreSkills(p).reduce((sum, k) => sum + p[k], 0) <= budget
  );
}
export function playerFile(p: Player) {
  if (!portable(p)) throw Error("Check the player name, number and ratings.");
  return JSON.stringify(
    { format, player: Object.fromEntries(keys.map((k) => [k, p[k]])) },
    null,
    2,
  );
}
export function readPlayerFile(text: string, id: string) {
  const data = JSON.parse(text);
  if (
    data?.format !== format ||
    !data.player ||
    typeof data.player !== "object" ||
    Array.isArray(data.player)
  )
    throw Error("Unknown player format");
  // Only carry editable fields. Identity, history and locks belong to the destination club.
  const p = {
    ...Object.fromEntries(
      keys.filter((k) => Object.hasOwn(data.player, k)).map((k) => [k, data.player[k]]),
    ),
    id,
    locked: false,
  } as Player;
  if (!portable(p)) throw Error("Invalid player");
  return { ...p, name: p.name.trim() };
}
