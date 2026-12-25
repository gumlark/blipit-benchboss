import { hashSeed } from "../../engine/src/random";
import type { LeagueRates, Rates } from "../../engine/src/types";
import type { RosterPlayer } from "./roster";

/**
 * What the app starts with: two clubs, and any club a person makes.
 * There is no season until someone builds one.
 */
export type Club = {
  id: string;
  city: string;
  nickname: string;
  abbrev: string;
  colors: { primary: string; secondary: string; accent: string };
  rates: Rates;
  players: RosterPlayer[];
  demo: boolean;
};

export const EXHIBITION: LeagueRates = {
  gf: 3.1,
  sf: 28,
  pen: 3.6,
  hits: 22,
  miss: 14,
  blocked: 15,
  ppg: 0.55,
  shg: 0.06,
  faceoffs: 55,
  homeEdge: 0.05,
  otOfExtra: 0.66,
  otShare: 0.14,
};

type Hand = "L" | "R";
type Row = [string, string, string, number, Hand, number, number, number, number];

const RATES: Record<string, Rates> = {
  RED: { gf: 3.25, ga: 2.9, sf: 30, sa: 27, miss: 14, blocked: 15, hits: 24, pen: 3.4, pim: 8, fo: 52, ppg: 0.55, shg: 0.06 },
  MAR: { gf: 2.95, ga: 3.15, sf: 27, sa: 30, miss: 13, blocked: 16, hits: 20, pen: 3.8, pim: 8, fo: 49, ppg: 0.48, shg: 0.05 },
};

const IRON: Row[] = [
  ["C", "Noah", "Berg", 19, "L", 183, 86, 22, 28],
  ["C", "Eli", "Frost", 91, "R", 180, 82, 16, 30],
  ["C", "Pavel", "Novak", 13, "L", 185, 88, 14, 22],
  ["C", "Quinn", "Adler", 8, "R", 178, 80, 11, 19],
  ["L", "Marcus", "Cho", 22, "L", 186, 90, 18, 16],
  ["L", "Jonah", "Keller", 71, "L", 181, 84, 12, 18],
  ["L", "Wes", "Sato", 17, "L", 184, 87, 9, 14],
  ["L", "Andre", "Lind", 26, "R", 179, 81, 7, 11],
  ["R", "Ivan", "Rossi", 88, "R", 182, 85, 20, 21],
  ["R", "Calvin", "Holt", 61, "R", 188, 93, 15, 12],
  ["R", "Reed", "Okada", 10, "R", 177, 79, 8, 15],
  ["R", "Felix", "Varga", 44, "L", 183, 86, 6, 10],
  ["F", "Theo", "Walsh", 37, "R", 181, 83, 4, 8],
  ["F", "Hugo", "Engstrom", 15, "L", 190, 96, 2, 6],
  ["D", "Blake", "Tremblay", 4, "L", 188, 94, 6, 22],
  ["D", "Owen", "Gallagher", 5, "R", 191, 98, 4, 18],
  ["D", "Grant", "Ibarra", 2, "R", 186, 92, 3, 14],
  ["D", "Silas", "Petrov", 27, "L", 193, 99, 2, 12],
  ["D", "Victor", "Costa", 8, "R", 185, 90, 1, 9],
  ["D", "Drew", "Ulrich", 55, "L", 187, 93, 1, 7],
  ["D", "Yuri", "Dahl", 3, "R", 192, 100, 0, 5],
  ["G", "Leo", "Moreau", 30, "L", 193, 91, 14, 0],
  ["G", "Nate", "Young", 35, "R", 188, 86, 8, 0],
];

const FOG: Row[] = [
  ["C", "Adrian", "Almeida", 9, "R", 181, 84, 19, 26],
  ["C", "Cole", "Burke", 21, "L", 178, 80, 15, 24],
  ["C", "Cameron", "Jensen", 11, "R", 184, 87, 12, 20],
  ["C", "Brady", "Zimmer", 77, "R", 176, 78, 9, 16],
  ["L", "Anthony", "Drake", 18, "L", 185, 88, 17, 14],
  ["L", "Caleb", "Ellison", 72, "L", 182, 85, 11, 15],
  ["L", "Connor", "Gallant", 27, "R", 179, 82, 8, 12],
  ["L", "Drew", "Hale", 16, "L", 186, 90, 6, 9],
  ["R", "Alex", "Ivers", 63, "R", 183, 86, 18, 18],
  ["R", "Blake", "Jaro", 28, "R", 187, 91, 13, 11],
  ["R", "Calvin", "Knox", 14, "L", 180, 83, 7, 13],
  ["R", "Eli", "Moss", 41, "R", 175, 77, 5, 8],
  ["F", "Felix", "Nash", 36, "L", 182, 84, 3, 6],
  ["F", "Grant", "Ortiz", 12, "R", 189, 95, 1, 4],
  ["D", "Hugo", "Parr", 6, "L", 190, 96, 5, 20],
  ["D", "Ivan", "Quill", 4, "R", 192, 99, 3, 16],
  ["D", "Jonah", "Reeve", 24, "R", 186, 92, 2, 13],
  ["D", "Leo", "Soren", 8, "L", 188, 94, 1, 10],
  ["D", "Marcus", "Tate", 5, "R", 184, 89, 1, 8],
  ["D", "Nate", "Uno", 44, "L", 191, 97, 0, 6],
  ["D", "Owen", "Voss", 3, "R", 193, 101, 0, 4],
  ["G", "Pavel", "Ward", 31, "L", 191, 90, 12, 0],
  ["G", "Quinn", "York", 40, "R", 186, 84, 7, 0],
];

const paint = (rows: Row[], abbrev: string, base: number): RosterPlayer[] =>
  rows.map((row, index) => {
    const [pos, first, last, num, hand, heightCm, weightKg, mark, help] = row;
    const goalie = pos === "G";
    return {
      id: base + index,
      first,
      last,
      team: abbrev,
      pos,
      num,
      shoots: hand,
      gp: 30,
      g: goalie ? 0 : mark,
      a: goalie ? 2 : help,
      pts: goalie ? 2 : mark + help,
      sog: goalie ? 0 : 40 + mark * 8,
      pim: 8 + (index % 5) * 3,
      toi: goalie ? 1600 : 700 + mark * 20,
      fo: pos === "C" ? 400 + mark * 8 : 0,
      wins: goalie ? mark : undefined,
      svp: goalie ? 0.9 + mark / 200 : undefined,
      heightCm,
      weightKg,
    };
  });

const club = (
  id: string,
  city: string,
  nickname: string,
  abbrev: string,
  colors: Club["colors"],
  rows: Row[],
  base: number,
): Club => ({
  id,
  city,
  nickname,
  abbrev,
  colors,
  rates: RATES[abbrev]!,
  players: paint(rows, abbrev, base),
  demo: true,
});

export const demoClubs = (): Club[] => [
  club("demo-redhook", "Redhook", "Iron", "RED", { primary: "#8c1d18", secondary: "#f4fbff", accent: "#f2c14e" }, IRON, 1000),
  club("demo-marrow", "Marrow", "Fog", "MAR", { primary: "#0b3a66", secondary: "#d7f3ff", accent: "#c8102e" }, FOG, 2000),
];

/** A saved list, or the two clubs a new install starts with. */
export const openingClubs = (saved: Club[] | null | undefined): Club[] =>
  saved && saved.length > 0 ? saved : demoClubs();

const FIRST = ["Adrian", "Alex", "Andre", "Blake", "Cole", "Drew", "Eli", "Felix", "Grant", "Hugo", "Ivan", "Jonah", "Leo", "Marcus", "Nate", "Owen", "Pavel", "Quinn", "Reed", "Silas", "Theo", "Victor", "Wes"];
const LAST = ["Adler", "Berg", "Cho", "Drake", "Frost", "Holt", "Ibarra", "Jensen", "Keller", "Lind", "Moreau", "Novak", "Okada", "Petrov", "Rossi", "Sato", "Tremblay", "Varga", "Walsh", "Young", "Costa", "Dahl"];
const SLOTS = ["C", "C", "C", "C", "L", "L", "L", "L", "R", "R", "R", "R", "F", "F", "D", "D", "D", "D", "D", "D", "D", "G", "G"];
const PAINT = [
  ["#0e3b2e", "#e7f6ff", "#d4af37"],
  ["#3b1d4a", "#f7e7ff", "#c9a227"],
  ["#1a2744", "#f4fbff", "#ff6b3d"],
];

const unit = (seed: number, key: string) => {
  const n = hashSeed(`${seed}:${key}`);
  return n / 4294967296;
};

/** A made club with a full list. The same city, name, and mark always make the same people. */
export const newClub = (input: { city: string; nickname: string; abbrev: string; colors?: Club["colors"] }): Club => {
  const abbrev = input.abbrev.toUpperCase();
  const seed = hashSeed(`${input.city}:${input.nickname}:${abbrev}`);
  const colors = input.colors ?? {
    primary: PAINT[seed % PAINT.length]![0]!,
    secondary: PAINT[seed % PAINT.length]![1]!,
    accent: PAINT[seed % PAINT.length]![2]!,
  };
  const used = new Set<string>();
  const players = SLOTS.map((pos, slot) => {
    let n = 0;
    let first = FIRST[Math.floor(unit(seed, `f${slot}`) * FIRST.length)]!;
    let last = LAST[Math.floor(unit(seed, `l${slot}${n}`) * LAST.length)]!;
    while (used.has(`${first} ${last}`) && n < 12) {
      n += 1;
      last = LAST[Math.floor(unit(seed, `l${slot}${n}`) * LAST.length)]!;
    }
    used.add(`${first} ${last}`);
    const skill = unit(seed, `s${slot}`);
    const goals = pos === "G" ? 0 : Math.round(skill * (pos === "D" ? 10 : 24));
    const assists = pos === "G" ? 1 : Math.round(skill * 28);
    return {
      id: 3000 + (seed % 100000) * 100 + slot,
      first,
      last,
      team: abbrev,
      pos,
      num: 2 + Math.floor(unit(seed, `n${slot}`) * 90),
      shoots: unit(seed, `h${slot}`) < 0.35 ? "L" : "R",
      gp: 20,
      g: goals,
      a: assists,
      pts: goals + assists,
      sog: pos === "G" ? 0 : Math.round(30 + skill * 140),
      pim: Math.round(unit(seed, `p${slot}`) * 30),
      toi: 600 + Math.round(skill * 600),
      fo: pos === "C" ? Math.round(180 + skill * 400) : 0,
      wins: pos === "G" ? Math.round(6 + skill * 12) : undefined,
      svp: pos === "G" ? 0.9 + skill * 0.05 : undefined,
      heightCm: Math.round((pos === "G" ? 188 : 178) + unit(seed, `ht${slot}`) * 14),
      weightKg: Math.round((pos === "G" ? 88 : 80) + unit(seed, `wt${slot}`) * 18),
    } satisfies RosterPlayer;
  });
  return {
    id: `club-${seed.toString(16)}`,
    city: input.city,
    nickname: input.nickname,
    abbrev,
    colors,
    rates: { gf: 3.05, ga: 3.05, sf: 28, sa: 28, miss: 14, blocked: 15, hits: 22, pen: 3.5, pim: 8, fo: 50, ppg: 0.5, shg: 0.05 },
    players,
    demo: false,
  };
};

export const rosterProblem = (players: RosterPlayer[]): string | null => {
  const count = (group: string) => players.filter((player) => (group === "F" ? player.pos !== "D" && player.pos !== "G" : player.pos === group)).length;
  if (count("F") < 12) return "A club needs at least 12 forwards.";
  if (count("D") < 6) return "A club needs at least 6 defensemen.";
  if (count("G") < 2) return "A club needs 2 goalies.";
  return null;
};
