/** The pages. The address is the page, the same way Legends does it. */
export const PATHS = {
  home: "/",
  standings: "/standings",
  schedule: "/schedule",
  team: (abbrev: string) => `/teams/${abbrev}`,
  player: (abbrev: string, id: number) => `/teams/${abbrev}/players/${id}`,
  game: (id: number) => `/games/${id}`,
} as const;
