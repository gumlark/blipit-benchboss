import type { Rates } from "./types";

export type Body = { heightCm: number; weightKg: number };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Heavier clubs hit and take more penalties. Taller clubs shoot a little more. */
export const leanOf = (bodies: Body[]) => {
  if (!bodies.length) return { hits: 1, pen: 1, shot: 1 };
  const weight = bodies.reduce((sum, body) => sum + body.weightKg, 0) / bodies.length;
  const height = bodies.reduce((sum, body) => sum + body.heightCm, 0) / bodies.length;
  return {
    hits: clamp(1 + (weight - 91) / 80, 0.85, 1.25),
    pen: clamp(1 + (weight - 91) / 120, 0.85, 1.2),
    shot: clamp(1 + (height - 185) / 80, 0.9, 1.12),
  };
};

export const ratesWithBodies = (rates: Rates, bodies: Body[]): Rates => {
  const lean = leanOf(bodies);
  return {
    ...rates,
    hits: rates.hits * lean.hits,
    pen: rates.pen * lean.pen,
    sf: rates.sf * lean.shot,
    gf: rates.gf * lean.shot,
  };
};
