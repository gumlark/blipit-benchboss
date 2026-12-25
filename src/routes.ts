/** The pages. A new install has clubs and an exhibition, not a season. */
export const PATHS = {
  home: "/",
  exhibition: "/exhibition",
  create: "/teams/new",
  edit: (id: string) => `/teams/${id}/edit`,
  team: (abbrev: string) => `/teams/${abbrev}`,
  player: (abbrev: string, id: number) => `/teams/${abbrev}/players/${id}`,
  play: (awayId: string, homeId: string) => `/play/${awayId}/${homeId}`,
} as const;
