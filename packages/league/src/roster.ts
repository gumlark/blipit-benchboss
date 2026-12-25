/**
 * NHL game night.
 * A club lists everyone on the current roster (often 14 or more forwards,
 * 7 defensemen, 2 or 3 goalies). The dressed list is 18 skaters and 2 goalies:
 * 12 forwards and 6 defensemen. Everyone else is a scratch. Nobody is invented.
 */

export type RosterPlayer = {
  id: number;
  first: string;
  last: string;
  team: string;
  pos: string;
  num?: number | null;
  shoots?: string;
  gp?: number;
  g?: number;
  a?: number;
  pts?: number;
  sog?: number;
  pim?: number;
  toi?: number;
  fo?: number;
  ppg?: number;
  shg?: number;
  svp?: number;
  sa?: number;
  sv?: number;
  wins?: number;
  heightCm?: number;
  weightKg?: number;
};

export const DRESSED_FORWARDS = 12;
export const DRESSED_DEFENSE = 6;
export const DRESSED_GOALIES = 2;

export type Group = "F" | "D" | "G";

export const groupOf = (pos: string): Group => {
  if (pos === "G") return "G";
  if (pos === "D") return "D";
  return "F";
};

const rankSkater = (player: RosterPlayer) =>
  (player.g ?? 0) * 3 + (player.a ?? 0) + (player.toi ?? 0) / 800 + (player.gp ?? 0) / 80;

export type Dressed = {
  forwards: RosterPlayer[];
  defense: RosterPlayer[];
  goalies: RosterPlayer[];
  scratches: RosterPlayer[];
  lines: RosterPlayer[][];
  pairs: RosterPlayer[][];
  counts: Record<Group, number>;
};

const take = (pool: RosterPlayer[], fallback: RosterPlayer[]) =>
  pool.shift() ?? fallback.shift();

export const dress = (players: RosterPlayer[]): Dressed => {
  const forwards = players.filter((p) => groupOf(p.pos) === "F").sort((a, b) => rankSkater(b) - rankSkater(a));
  const defense = players.filter((p) => groupOf(p.pos) === "D").sort((a, b) => rankSkater(b) - rankSkater(a));
  const goalies = players
    .filter((p) => groupOf(p.pos) === "G")
    .sort((a, b) => (b.gp ?? 0) - (a.gp ?? 0) || (b.svp ?? 0) - (a.svp ?? 0));
  const dressedF = forwards.slice(0, DRESSED_FORWARDS);
  const dressedD = defense.slice(0, DRESSED_DEFENSE);
  const dressedG = goalies.slice(0, DRESSED_GOALIES);
  const dressedIds = new Set([...dressedF, ...dressedD, ...dressedG].map((p) => p.id));
  const centers = dressedF.filter((p) => p.pos === "C");
  const left = dressedF.filter((p) => p.pos === "L" || p.pos === "LW");
  const right = dressedF.filter((p) => p.pos === "R" || p.pos === "RW");
  const spare = dressedF.filter((p) => !["C", "L", "LW", "R", "RW"].includes(p.pos));
  const lines: RosterPlayer[][] = [];
  const c = [...centers];
  const l = [...left];
  const r = [...right];
  const extra = [...spare];
  for (let i = 0; i < 4; i++) {
    const line = [take(l, extra.length ? extra : c), take(c, extra), take(r, extra.length ? extra : c)].filter(
      (p): p is RosterPlayer => Boolean(p),
    );
    if (line.length) lines.push(line);
  }
  const pairs: RosterPlayer[][] = [];
  for (let i = 0; i < dressedD.length; i += 2) pairs.push(dressedD.slice(i, i + 2));
  return {
    forwards: dressedF,
    defense: dressedD,
    goalies: dressedG,
    scratches: players.filter((p) => !dressedIds.has(p.id)),
    lines,
    pairs,
    counts: { F: forwards.length, D: defense.length, G: goalies.length },
  };
};
