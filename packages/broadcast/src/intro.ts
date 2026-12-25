export type Starter = { last: string; pos: string };

export type IntroBeat = {
  side: "home" | "away";
  title: string;
  line: string;
};

const names = (players: Starter[]) => players.map((player) => player.last).join(", ") || "the starters";

const beat = (
  side: "home" | "away",
  city: string,
  club: string,
  players: Starter[],
): IntroBeat => {
  const goalie = players.find((player) => player.pos === "G");
  const defense = players.filter((player) => player.pos === "D").slice(0, 2);
  const forwards = players.filter((player) => player.pos !== "G" && player.pos !== "D").slice(0, 3);
  const homeClub = side === "home";
  return {
    side,
    title: homeClub ? `Your ${club}` : `Visiting · ${club}`,
    line: `${homeClub ? `And now, your ${club}.` : `Visiting from ${city}, the ${club}.`} In goal, ${goalie?.last ?? "the starter"}. Defense, ${names(defense)}. Forwards, ${names(forwards)}.`,
  };
};

/** Visitors, then the home club. Same order as a building intro. */
export const teamIntros = (clubs: {
  awayCity: string;
  awayName: string;
  homeCity: string;
  homeName: string;
  away: Starter[];
  home: Starter[];
}): IntroBeat[] => [
  beat("away", clubs.awayCity, clubs.awayName, clubs.away),
  beat("home", clubs.homeCity, clubs.homeName, clubs.home),
];
