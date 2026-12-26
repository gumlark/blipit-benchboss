import type { Stats } from "./types";

export const newStats = (): Stats => ({
  goals: 0,
  assists: 0,
  shots: 0,
  plus: 0,
  pim: 0,
  pp: 0,
  sh: 0,
  toi: 0,
  fo: 0,
  draws: 0,
  blocks: 0,
  hits: 0,
  against: 0,
  saves: 0,
  shutouts: 0,
  shifts: 0,
  takeaways: 0,
});
export function sumStats(rows: readonly Stats[]): Stats {
  const sum = newStats();
  for (const key of Object.keys(sum) as (keyof Stats)[]) {
    for (const row of rows) sum[key] += row[key];
  }
  sum.toi = Math.round(sum.toi * 5) / 5;
  return sum;
}
export const rates = (s: Stats) => ({
  sv: s.against ? s.saves / s.against : 0,
  gaa: s.toi ? ((s.against - s.saves) * 3600) / s.toi : 0,
});
