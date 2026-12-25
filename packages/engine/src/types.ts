export type Side = "home" | "away";

export type Strategy = "balanced" | "aggressive" | "defensive" | "trap";

/** Per-game rates, the same units MoneyPuck and the NHL table use. */
export type Rates = {
  gf: number;
  ga: number;
  sf: number;
  sa: number;
  miss: number;
  blocked: number;
  hits: number;
  pen: number;
  pim: number;
  fo: number;
  ppg: number;
  shg: number;
};

export type LeagueRates = {
  gf: number;
  sf: number;
  pen: number;
  hits: number;
  miss: number;
  blocked: number;
  ppg: number;
  shg: number;
  faceoffs: number;
  /** Half the gap between home and road goals per game. Added to the home side. */
  homeEdge: number;
  /** Of games that leave regulation tied, the share decided by a 3-on-3 goal. */
  otOfExtra: number;
  /** Share of all games that end with a 3-on-3 goal. Those goals are already inside gf. */
  otShare: number;
};

export type SkaterCard = {
  id: number;
  last: string;
  pos: string;
  g: number;
  a: number;
  sog: number;
  pim: number;
  fo: number;
};

export type Counts = {
  goals: Record<Side, number>;
  shots: Record<Side, number>;
  miss: Record<Side, number>;
  blocked: Record<Side, number>;
  hits: Record<Side, number>;
  pens: Record<Side, number>;
  ppg: Record<Side, number>;
  shg: Record<Side, number>;
  faceoffs: number;
  faceoffWins: Record<Side, number>;
  outcome: "REG" | "OT" | "SO";
  extraWinner: Side | null;
  /** Scoreboard goals. A shootout win adds one, which the NHL does not count in team totals. */
  scoreboard: Record<Side, number>;
};

/** One broadcast event. Real NHL tapes and projected games share this shape. */
export type TapeEvent = {
  p: number;
  pt: "REG" | "OT" | "SO";
  tr: string;
  k: string;
  side?: Side;
  pid?: number;
  a1?: number;
  a2?: number;
  shot?: string;
  pen?: string;
  dur?: number;
  sit?: string;
  as?: number;
  hs?: number;
  x?: number;
  y?: number;
  z?: string;
  goalie?: number;
  en?: boolean;
};
