export type Standing = {
  abbrev: string;
  division: string;
  conference: string;
  gp: number;
  w: number;
  l: number;
  otl: number;
  pts: number;
  rw: number;
  gf: number;
  ga: number;
};

export const sortStandings = (rows: Standing[]): Standing[] =>
  [...rows].sort(
    (a, b) =>
      b.pts - a.pts ||
      b.rw - a.rw ||
      b.gf - b.ga - (a.gf - a.ga) ||
      b.gf - a.gf ||
      a.abbrev.localeCompare(b.abbrev),
  );

/** NHL points: 2 for a win, 1 for an overtime or shootout loss. */
export const applyFinal = (
  row: Standing,
  goalsFor: number,
  goalsAgainst: number,
  outcome: "REG" | "OT" | "SO",
  won: boolean,
): Standing => ({
  ...row,
  gp: row.gp + 1,
  w: row.w + (won ? 1 : 0),
  l: row.l + (!won && outcome === "REG" ? 1 : 0),
  otl: row.otl + (!won && outcome !== "REG" ? 1 : 0),
  pts: row.pts + (won ? 2 : outcome === "REG" ? 0 : 1),
  rw: row.rw + (won && outcome === "REG" ? 1 : 0),
  gf: row.gf + goalsFor,
  ga: row.ga + goalsAgainst,
});
