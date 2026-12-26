export { replayAngle } from "./coverage";
import type { Team } from "@blipit/league";

type Section = { x: number; z: number; y: number };
export const seatSections = {
  A: "center",
  B: "blue line",
  C: "corner",
  D: "end",
  E: "benches",
  F: "visitors",
  G: "corner",
  H: "end",
  I: "near corner",
} as const;
export type SeatChoice = { section: keyof typeof seatSections; row: number; place: number };
export const rowCount = 14,
  seatsPerRow = 9;
const middle = 5;
const favorites: Record<string, SeatChoice> = {
  "Seat · center": { section: "A", row: 3, place: middle },
  "Seat · corner": { section: "I", row: 3, place: middle },
  "Seat · goal": { section: "D", row: 1, place: middle },
};
export const seats = new Map<string, Section>([
  ["Seat · center", { x: 0, y: 14, z: 62 }],
  ["Seat · corner", { x: -90, y: 14, z: 51 }],
  ["Seat · goal", { x: 114, y: 9, z: -1 }],
]);
export function seatName({ section, row, place }: SeatChoice) {
  return (
    "Seat " +
    section +
    " · " +
    seatSections[section] +
    " · row " +
    row +
    (place === middle ? "" : " · seat " + place)
  );
}
export function seatChoice(name: string): SeatChoice | undefined {
  if (!name.startsWith("Seat ")) return;
  if (favorites[name]) return favorites[name];
  const match = /^Seat ([A-I]) · [a-z ]+ · row (\d+)(?: · seat (\d+))?$/.exec(name);
  if (!match) return;
  const section = match[1] as SeatChoice["section"],
    row = Number(match[2]),
    place = Number(match[3] ?? middle);
  const choice = { section, row, place };
  if (
    row >= 1 &&
    row <= rowCount &&
    place >= 1 &&
    place <= seatsPerRow &&
    seatName(choice) === name
  )
    return choice;
}
// These rows match the stagger and upper concourse in rink.ts. Shift along
// the tangent to a corner so the viewer stays on the same tier.
function position({ section, row, place }: SeatChoice): Section {
  const offset = (row - 1) * 3.2 + (row >= 9 ? 5 : 0);
  const y = 8 + (row - 1) * 1.56 + (row >= 9 ? 5 : 0);
  const shift = (place - middle) * 2.48;
  switch (section) {
    case "A":
      return { x: shift, y, z: 56 + offset };
    case "B":
      return { x: 26 + shift, y, z: 56 + offset };
    case "D":
      return { x: 114 + offset, y, z: -shift };
    case "E":
      return { x: -shift, y, z: -56 - offset };
    case "F":
      return { x: -26 - shift, y, z: -56 - offset };
    case "H":
      return { x: -114 - offset, y, z: shift };
    case "C":
    case "G":
    case "I": {
      const east = section === "C" ? 1 : -1,
        south = section === "G" ? -1 : 1;
      const a = (section === "I" ? 18 : 21) + offset * 0.7,
        b = (section === "I" ? 30 : 28.5) + offset * 0.7;
      const angle = (-east * south * shift) / Math.hypot(a, b);
      const c = Math.cos(angle),
        s = Math.sin(angle);
      return { x: east * (72 + a * c - b * s), y, z: south * (14.5 + b * c + a * s) };
    }
  }
}
export function seatEye(name: string) {
  const preset = seats.get(name);
  if (preset) return preset;
  const choice = seatChoice(name);
  return choice ? position(choice) : undefined;
}
for (const row of [1, 6, 12]) {
  for (const section of ["A", "B", "C", "D", "E", "F", "G", "H"] as const) {
    const choice = { section, row, place: middle };
    seats.set(seatName(choice), position(choice));
  }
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
  "Crease",
  "Rinkside",
  "High slot",
  "Goal line",
];
export const namedView = (team: Team, index: number) =>
  team.abbr + " #" + team.players[index].number + " · " + team.players[index].name;
// Two independently created clubs can share an abbreviation, number and player name.
export function actorView(teams: readonly Team[], side: number, i: number) {
  const label = namedView(teams[side], i);
  const other = teams[1 - side];
  return other &&
    other.abbr === teams[side].abbr &&
    other.players.slice(0, 20).some((_, j) => namedView(other, j) === label)
    ? label + (side === 0 ? " (away)" : " (home)")
    : label;
}
export function cameraChoices(teams: readonly Team[], current?: string) {
  return cameras.concat(
    teams.flatMap((team, side) =>
      team.players.slice(0, 20).map((_, i) => actorView(teams, side, i)),
    ),
    current && !seats.has(current) && seatChoice(current) ? [current] : [],
  );
}
