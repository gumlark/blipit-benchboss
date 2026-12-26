import type { Team } from "@blipit/league";

type Section = { x: number; z: number; y: number };
export const seats = new Map<string, Section>([
  ["Seat · center", { x: 0, y: 14, z: 62 }],
  ["Seat · corner", { x: -90, y: 14, z: 51 }],
  ["Seat · goal", { x: 114, y: 9, z: -1 }],
]);
for (const row of [1, 6, 12]) {
  const offset = (row - 1) * 3.2 + (row >= 9 ? 5 : 0);
  const y = 8 + (row - 1) * 1.56 + (row >= 9 ? 5 : 0);
  for (const [section, x, z] of [
    ["A · center", 0, 56 + offset],
    ["B · blue line", 26, 56 + offset],
    ["C · corner", 93 + offset * 0.7, 43 + offset * 0.7],
    ["D · end", 114 + offset, 0],
    ["E · benches", 0, -56 - offset],
    ["F · visitors", -26, -56 - offset],
    ["G · corner", -93 - offset * 0.7, -43 - offset * 0.7],
    ["H · end", -114 - offset, 0],
  ] as const)
    seats.set("Seat " + section + " · row " + row, { x, y, z });
}
export const cameras: string[] = [
  "Director",
  "Wide",
  "Overhead",
  "End zone",
  "Free",
  ...Array.from(seats.keys()).slice(0, 3),
  "Home goalie",
  "Away goalie",
  "Referee",
  ...Array.from(seats.keys()).slice(3),
];
export const namedView = (team: Team, index: number) =>
  team.abbr + " #" + team.players[index].number + " · " + team.players[index].name;
export function cameraChoices(teams: readonly Team[]) {
  return cameras.concat(
    teams.flatMap((team) => team.players.slice(0, 20).map((_, i) => namedView(team, i))),
  );
}
