import type { Team } from "@blipit/league";

export const cameras: string[] = [
  "Director",
  "Wide",
  "Overhead",
  "End zone",
  "Free",
  "Seat · center",
  "Seat · corner",
  "Seat · goal",
  "Home goalie",
  "Away goalie",
  "Referee",
];
export const namedView = (team: Team, index: number) =>
  team.abbr + " #" + team.players[index].number + " · " + team.players[index].name;
export function cameraChoices(teams: readonly Team[]) {
  return cameras.concat(
    teams.flatMap((team) => team.players.slice(0, 20).map((_, i) => namedView(team, i))),
  );
}
