import type { Game } from "@blipit/engine";
import type { Box, Season, Team } from "@blipit/league";
import type { RecordGame } from "../store";
export interface SeasonProps {
  aiRisk?: number;
  records: RecordGame[];
  path: string;
  teams: Team[];
  seasons: Season[];
  go: (path: string, replace?: boolean) => void;
  save: (season: Season) => Promise<Season | undefined>;
  remove: (id: string) => void;
  addTeams: (teams: Team[]) => Promise<void>;
  play: (game: Game, seasonId: string) => void;
  record: (box: Box, teams: [Team, Team], seasonId: string) => void;
  live: Game[];
}
export const root = (s: Season) => "/leagues/" + s.id;
export const clubPath = (s: Season, i: number) => root(s) + "/teams/" + s.teams[i].id;
export const playerPath = (s: Season, i: number, slot: number) =>
  clubPath(s, i) + "/players/" + s.teams[i].players[slot].id;
export const standingsLine = (w: number, l: number, otl: number) => [w, l, otl].join("–");
export const activeLock = (seasons: Season[], team: Team) =>
  seasons.find((s) => !s.champion && s.teams.some((t) => t.id === team.id));
export const clubName = (team: Team) => [team.city, team.name].filter(Boolean).join(" ");
export const identifier = () => crypto.randomUUID();
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "Unable to complete this action.";
