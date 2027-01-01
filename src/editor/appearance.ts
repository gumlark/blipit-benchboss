import { faceOptions, type Player } from "@blipit/league";

export const parts = ["Face", "Body", "Gear"] as const;
export type Part = (typeof parts)[number];
export type Focus =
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
export const groups = ["Everyone", "Forwards", "Defense", "Goalies", "Scratches"] as const;
export type Group = (typeof groups)[number];
export type Change = { id: string; parts: Part[] };
export const palette = [
  "#071d3c",
  "#134a98",
  "#006a88",
  "#099788",
  "#1c6950",
  "#8948ae",
  "#8b1642",
  "#c51b34",
  "#e95e20",
  "#f3b933",
  "#9cf7de",
  "#9edff9",
  "#f6f8ff",
  "#a1b3bd",
  "#3e5065",
  "#161b27",
];
export const skin = [
  "#f9d9b6",
  "#edbd98",
  "#d59771",
  "#b87951",
  "#935c43",
  "#6d4233",
  "#4e3023",
  "#34201a",
];
export const hair = [
  "#191818",
  "#523621",
  "#7b5338",
  "#c9915b",
  "#e6c68f",
  "#9d421d",
  "#8d9699",
  "#d9e5e7",
];
const labels = [
  "Navy",
  "Royal blue",
  "Ocean",
  "Teal",
  "Evergreen",
  "Violet",
  "Burgundy",
  "Crimson",
  "Orange",
  "Gold",
  "Mint",
  "Sky blue",
  "Ice white",
  "Silver",
  "Slate",
  "Charcoal",
  "Light ivory",
  "Honey",
  "Warm tan",
  "Amber",
  "Chestnut",
  "Mahogany",
  "Dark brown",
  "Deep brown",
  "Black",
  "Brown",
  "Chestnut",
  "Light brown",
  "Blond",
  "Auburn",
  "Gray",
  "Silver",
];
const spoken = new Map([...palette, ...skin, ...hair].map((hex, i) => [hex, labels[i]]));
export const colorName = (hex: string) => spoken.get(hex.toLowerCase()) ?? hex;

export function fields(part: Part, player: Player): (keyof Player)[] {
  if (part === "Face") return ["face", "skin", "hair"];
  if (part === "Body") return ["height", "build", "muscle"];
  return [
    "helmet",
    "gloves",
    "tape",
    "stick",
    "skateLaces",
    player.position === "G" ? "pads" : "visor",
  ];
}
export const differs = (a: Player, b: Player, part: Part) =>
  fields(part, a).some((k) => a[k] !== b[k]);

/** Part markers keep earlier whole-player draft markers meaningful. */
export const token = (id: string, part: Part) => id + "|" + part;
export function plan(
  players: readonly Player[],
  protectedParts: string[],
  group: Group,
  selected: readonly Part[],
  include: boolean,
  source?: Player,
): Change[] {
  return players.flatMap((p, i) => {
    if (source?.id === p.id) return [];
    const groupOf =
      i >= 20
        ? "Scratches"
        : p.position === "G"
          ? "Goalies"
          : p.position === "D"
            ? "Defense"
            : "Forwards";
    if (group !== "Everyone" && group !== groupOf) return [];
    const available = selected.filter(
      (part) =>
        include ||
        (!p.locked &&
          !protectedParts.includes(p.id) &&
          !protectedParts.includes(token(p.id, part))),
    );
    if (!available.length) return [];
    if (source && !differs(p, copyPart(p, source, "Gear"), "Gear")) return [];
    return [{ id: p.id, parts: available }];
  });
}

export function copyPart(player: Player, source: Player, part: Part) {
  const keys = fields(part, source);
  const result = { ...player };
  for (const key of fields(part, player)) {
    if (!keys.includes(key)) continue;
    if (source[key] === undefined) delete result[key];
    else Object.assign(result, { [key]: source[key] });
  }
  return result;
}

export function remix(
  players: readonly Player[],
  changes: Change[],
  source?: Player,
  random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
) {
  const counts = faceOptions.map((_, i) => players.filter((p) => p.face === i).length);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  return players.map((p) => {
    const change = changes.find((c) => c.id === p.id);
    if (!change) return p;
    if (source) return copyPart(p, source, "Gear");
    const q = { ...p };
    if (change.parts.includes("Face")) {
      const choices = counts.map((_, i) => i).filter((i) => i !== p.face);
      const fewest = Math.min(...choices.map((i) => counts[i]));
      q.face = pick(choices.filter((i) => counts[i] === fewest));
      counts[p.face]--;
      counts[q.face]++;
      q.skin = pick(skin);
      q.hair = pick(hair);
    }
    if (change.parts.includes("Body")) {
      q.height = 67 + Math.floor(random() * 14);
      q.build = pick([1, 2, 3, 3, 4, 5]);
      q.muscle = pick([1, 2, 3, 3, 4, 5]);
      if (!differs(p, q, "Body")) q.build = (q.build % 5) + 1;
    }
    if (change.parts.includes("Gear")) {
      q.helmet = pick(["#161b27", "#f6f8ff", "#071d3c"]);
      q.gloves = pick(palette);
      q.tape = pick(palette.filter((c) => c !== p.tape));
      q.stick = pick(["#161b27", "#3e5065", "#c9915b", "#8948ae"]);
      q.skateLaces = pick(["#f6f8ff", "#f3b933", "#a1b3bd"]);
      if (q.position === "G") q.pads = pick(palette);
      else q.visor = random() < 0.65;
    }
    return q;
  });
}
