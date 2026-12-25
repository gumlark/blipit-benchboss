/**
 * A made-up hockey league. Cities can be real places. Clubs, players, and the season are not.
 * Nothing here is an NHL team, an NHL season, or a real player.
 */
import type { Rates } from "../../engine/src/types";
import { hashSeed } from "../../engine/src/random";
import type { RosterPlayer } from "./roster";
import type { Standing } from "./standings";

const CITIES = [
  "Albany",
  "Boise",
  "Cedar",
  "Dover",
  "Erie",
  "Fresno",
  "Galena",
  "Helena",
  "Ithaca",
  "Juneau",
  "Keene",
  "Laramie",
  "Macon",
  "Napa",
  "Ogden",
  "Provo",
  "Quincy",
  "Reno",
  "Salem",
  "Toledo",
  "Utica",
  "Vail",
  "Waco",
  "Yonkers",
] as const;

const NICKNAMES = [
  "Aces",
  "Admirals",
  "Comets",
  "Cyclones",
  "Hounds",
  "Lancers",
  "Lynx",
  "Phantoms",
  "Pioneers",
  "Ravens",
  "Storm",
  "Voyageurs",
  "Wolves",
  "Gulls",
  "Hammers",
  "Icemen",
] as const;

const FIRST = [
  "Adrian", "Alex", "Andre", "Anthony", "Blake", "Brady", "Caleb", "Calvin",
  "Cameron", "Cole", "Connor", "Drew", "Eli", "Felix", "Grant", "Hugo",
  "Ivan", "Jonah", "Leo", "Marcus", "Nate", "Owen", "Pavel", "Quinn",
  "Reed", "Silas", "Theo", "Victor", "Wes", "Yuri",
];

const LAST = [
  "Adler", "Berg", "Cho", "Drake", "Ellison", "Frost", "Gallagher", "Holt",
  "Ibarra", "Jensen", "Keller", "Lind", "Moreau", "Novak", "Okada", "Petrov",
  "Quinn", "Rossi", "Sato", "Tremblay", "Ulrich", "Varga", "Walsh", "Young",
  "Zimmer", "Almeida", "Burke", "Costa", "Dahl", "Engstrom",
];

const PAINT = [
  ["#0b3a66", "#d7f3ff", "#c8102e"],
  ["#8c1d18", "#f4fbff", "#f2c14e"],
  ["#0e3b2e", "#e7f6ff", "#d4af37"],
  ["#1d3a6e", "#ffffff", "#e23b3b"],
  ["#12324d", "#f4fbff", "#3ec6ff"],
  ["#3b1d4a", "#f7e7ff", "#c9a227"],
  ["#0f2a24", "#e8fff4", "#b5a36a"],
  ["#1a2744", "#f4fbff", "#ff6b3d"],
];

const DIVISIONS = [
  { conference: "East", division: "Harbor" },
  { conference: "East", division: "Ridge" },
  { conference: "West", division: "Prairie" },
  { conference: "West", division: "Coast" },
] as const;

export type FictionTeam = {
  abbrev: string;
  name: string;
  nickname: string;
  city: string;
  conference: string;
  division: string;
  colors: { primary: string; secondary: string; accent: string };
  rosterSize: { F: number; D: number; G: number };
  record: Standing;
  rates: Rates;
};

export type FictionGame = {
  id: number;
  date: string;
  state: "FUT";
  away: string;
  home: string;
  awayScore: null;
  homeScore: null;
  outcome: null;
  venue: string;
  /** One number for the night. The score and the tape both come from it. */
  seed: number;
};

const mix = (hash: number, value: number): number => {
  let k = Math.imul(value, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  const h = hash ^ Math.imul(k, 0x1b873593);
  return (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0;
};

const finish = (hash: number): number => {
  let h = hash;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

const unit = (seed: number, parts: (string | number)[]): number => {
  let h = mix(0x9747b28c, seed);
  for (const part of parts) {
    if (typeof part === "number") h = mix(h, part);
    else for (let i = 0; i < part.length; i++) h = mix(h, part.charCodeAt(i));
    h = mix(h, 0x5f);
  }
  return finish(h) / 4294967296;
};

const pick = <T,>(seed: number, key: (string | number)[], list: readonly T[]): T =>
  list[Math.floor(unit(seed, key) * list.length)]!;

const abbrevFor = (city: string, used: Set<string>): string => {
  const letters = city.replace(/[^A-Za-z]/g, "").toUpperCase();
  for (let n = 3; n <= letters.length; n++) {
    const candidate = letters.slice(0, n);
    if (!used.has(candidate)) return candidate;
  }
  let n = 2;
  while (used.has(`${letters.slice(0, 2)}${n}`)) n += 1;
  return `${letters.slice(0, 2)}${n}`;
};

const dateOf = (day: number): string => {
  const start = new Date(Date.UTC(2027, 9, 6));
  start.setUTCDate(start.getUTCDate() + day);
  return start.toISOString().slice(0, 10);
};

const POSITIONS = [
  ...Array(4).fill("C"),
  ...Array(4).fill("L"),
  ...Array(4).fill("R"),
  ...Array(2).fill("F"),
  ...Array(7).fill("D"),
  ...Array(2).fill("G"),
] as const;

export const makeLeague = (master = "blipit-ice:season-1") => {
  let seed = 2166136261;
  for (let i = 0; i < master.length; i++) {
    seed ^= master.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  seed >>>= 0;

  const order = <T,>(list: readonly T[], key: string): T[] => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(unit(seed, [key, i]) * (i + 1));
      const swap = copy[i]!;
      copy[i] = copy[j]!;
      copy[j] = swap;
    }
    return copy;
  };

  const cities = order(CITIES, "cities");
  const nicknames = order(NICKNAMES, "nicks");
  const usedAbbrev = new Set<string>();
  const teams: FictionTeam[] = [];
  for (let i = 0; i < 16; i++) {
    const city = cities[i]!;
    const nickname = nicknames[i]!;
    const abbrev = abbrevFor(city, usedAbbrev);
    usedAbbrev.add(abbrev);
    const paint = PAINT[i % PAINT.length]!;
    const spot = DIVISIONS[Math.floor(i / 4)]!;
    const talent = 0.84 + unit(seed, ["talent", abbrev]) * 0.32;
    const gf = 3.1 * talent;
    const ga = 3.1 * (1.16 - (talent - 0.84));
    teams.push({
      abbrev,
      name: `${city} ${nickname}`,
      nickname,
      city,
      conference: spot.conference,
      division: spot.division,
      colors: { primary: paint[0], secondary: paint[1], accent: paint[2] },
      rosterSize: { F: 14, D: 7, G: 2 },
      record: { abbrev, division: spot.division, conference: spot.conference, gp: 0, w: 0, l: 0, otl: 0, pts: 0, rw: 0, gf: 0, ga: 0 },
      rates: {
        gf,
        ga,
        sf: 28 * (0.9 + unit(seed, ["sf", abbrev]) * 0.2),
        sa: 28 * (0.9 + unit(seed, ["sa", abbrev]) * 0.2),
        miss: 14,
        blocked: 15,
        hits: 18 + unit(seed, ["hits", abbrev]) * 8,
        pen: 3.2 + unit(seed, ["pen", abbrev]) * 0.8,
        pim: 8,
        fo: 50 + unit(seed, ["fo", abbrev]) * 8,
        ppg: 0.4 + unit(seed, ["pp", abbrev]) * 0.35,
        shg: 0.05,
      },
    });
  }

  const usedNames = new Set<string>();
  const players: RosterPlayer[] = [];
  let id = 1;
  for (const team of teams) {
    POSITIONS.forEach((pos, slot) => {
      let first = pick(seed, ["first", team.abbrev, slot], FIRST);
      let last = pick(seed, ["last", team.abbrev, slot], LAST);
      let n = 0;
      while (usedNames.has(`${first} ${last}`) && n < 20) {
        last = pick(seed, ["last", team.abbrev, slot, n], LAST);
        n += 1;
      }
      usedNames.add(`${first} ${last}`);
      const skill = unit(seed, ["skill", team.abbrev, slot]);
      const goals = pos === "G" ? 0 : Math.round(skill * (pos === "D" ? 12 : 32));
      const tall = pos === "G" ? 188 : 176;
      const heavy = pos === "G" ? 90 : 80;
      players.push({
        id,
        first,
        last,
        team: team.abbrev,
        pos,
        num: 2 + Math.floor(unit(seed, ["num", id]) * 96),
        shoots: unit(seed, ["hand", id]) < 0.35 ? "L" : "R",
        heightCm: Math.round(tall + unit(seed, ["ht", id]) * (pos === "G" ? 12 : 18)),
        weightKg: Math.round(heavy + unit(seed, ["wt", id]) * (pos === "G" ? 16 : 26)),
        gp: 30,
        g: goals,
        a: pos === "G" ? Math.round(skill * 4) : Math.round(skill * 40),
        pts: 0,
        sog: pos === "G" ? 0 : Math.round(40 + skill * 180),
        pim: Math.round(unit(seed, ["pim", id]) * 40),
        toi: 700 + Math.round(skill * 700),
        fo: pos === "C" ? Math.round(200 + skill * 500) : 0,
        svp: pos === "G" ? 0.89 + skill * 0.07 : undefined,
        wins: pos === "G" ? Math.round(6 + skill * 16) : undefined,
      });
      id += 1;
    });
  }

  const row = teams.map((team) => team.abbrev);
  const games: FictionGame[] = [];
  let gameId = 1;
  const half = row.length - 1;
  const pairRound = (rotation: string[]) => {
    const order = [row[0]!, ...rotation];
    const pairs: { left: string; right: string }[] = [];
    for (let i = 0; i < order.length / 2; i++) {
      pairs.push({ left: order[i]!, right: order[order.length - 1 - i]! });
    }
    return pairs;
  };
  const turn = (rotation: string[]) => {
    const next = [...rotation];
    const last = next.pop()!;
    next.unshift(last);
    return next;
  };
  const add = (round: number, left: string, right: string, swap: boolean) => {
    const home = swap ? right : left;
    const away = swap ? left : right;
    const date = dateOf(round);
    const club = teams.find((team) => team.abbrev === home)!;
    games.push({
      id: gameId,
      date,
      state: "FUT",
      away,
      home,
      awayScore: null,
      homeScore: null,
      outcome: null,
      venue: `${club.city} Arena`,
      seed: hashSeed(`${master}:${away}@${home}:${date}`),
    });
    gameId += 1;
  };
  let rotation = row.slice(1);
  for (let round = 0; round < half; round++) {
    for (const pair of pairRound(rotation)) add(round, pair.left, pair.right, round % 2 === 1);
    rotation = turn(rotation);
  }
  rotation = row.slice(1);
  for (let round = 0; round < half; round++) {
    for (const pair of pairRound(rotation)) add(half + round, pair.left, pair.right, round % 2 === 0);
    rotation = turn(rotation);
  }

  return {
    league: {
      asOf: "Season 1",
      played: 0,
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
    },
    teams,
    players,
    schedule: games,
  };
};
