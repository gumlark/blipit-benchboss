import { openingClubs } from "../../packages/league/src/index";
import type { Club } from "../../packages/league/src/index";

const KEY = "blipit-ice:clubs";

export const loadClubs = (): Club[] => {
  let saved: Club[] | null = null;
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    saved = Array.isArray(parsed) ? (parsed as Club[]) : null;
  } catch {
    saved = null;
  }
  const clubs = openingClubs(saved);
  if (!saved?.length) localStorage.setItem(KEY, JSON.stringify(clubs));
  return clubs;
};

export const saveClubs = (clubs: Club[]) => {
  localStorage.setItem(KEY, JSON.stringify(clubs));
};
