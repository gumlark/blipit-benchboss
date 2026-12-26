export type Position = "C" | "LW" | "RW" | "D" | "G";
export const skills = [
  "skating",
  "shot",
  "passing",
  "defense",
  "awareness",
  "reflexes",
  "stamina",
  "discipline",
] as const;
export type Skill = (typeof skills)[number];
export type Player = {
  id: string;
  name: string;
  number: number;
  position: Position;
  hand: "L" | "R";
  skin: string;
  hair: string;
  height: number;
  build: number;
  face: number;
  muscle?: number;
  helmet?: string;
  gloves?: string;
  stick?: string;
  pads?: string;
  skateLaces?: string;
  visor: boolean;
  tape: string;
  locked: boolean;
  aggression: number;
  creativity: number;
} & Record<Skill, number>;
export type Units = { pp: number[]; pk: number[]; ot: number[]; so: number[] };
export type Team = {
  id: string;
  city: string;
  name: string;
  abbr: string;
  primary: string;
  secondary: string;
  crest: string;
  home: string;
  away: string;
  front?: "Crest" | "City" | "Name" | "Number";
  sleeves?: "Bands" | "Shoulders" | "Plain";
  stripes: "Double" | "Single" | "Plain";
  players: Player[];
  /** Last allocated replacement number. Never recycle an identity from a previous roster. */
  playerSerial?: number;
  units: Units;
  revision: string;
  starter: number;
};
export type Stats = {
  goals: number;
  assists: number;
  shots: number;
  plus: number;
  pim: number;
  pp: number;
  sh: number;
  toi: number;
  fo: number;
  draws: number;
  blocks: number;
  hits: number;
  against: number;
  saves: number;
  shutouts: number;
  shifts: number;
  takeaways: number;
};
export type Box = {
  id: string;
  seed: string;
  teams: string[];
  score: number[];
  periods: number[][];
  shots: number[];
  stats: Stats[];
  period: number;
  shootout: number[];
  goals: { period: number; clock: number; player: number; helpers: number[]; type: string }[];
  forfeit: number;
};
