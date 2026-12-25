/** The pages. Home is the menu. Each line on it is an address. */
export const PATHS = {
  home: "/",
  exhibition: "/exhibition",
  teams: "/teams",
  create: "/teams/new",
  edit: (id: string) => `/teams/${id}/edit`,
  team: (abbrev: string) => `/teams/${abbrev}`,
  player: (abbrev: string, id: number) => `/teams/${abbrev}/players/${id}`,
  play: (awayId: string, homeId: string) => `/play/${awayId}/${homeId}`,
} as const;