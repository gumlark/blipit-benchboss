/** Where the puck, the skaters, and the officials are for one play. Feet, center ice is 0,0. */

export type Spot = { x: number; y: number };

export type Sight = {
  puck: Spot;
  home: Spot[];
  away: Spot[];
  officials: Spot[];
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

const around = (puck: Spot, dx: number, dy: number): Spot => ({
  x: clamp(puck.x + dx, -96, 96),
  y: clamp(puck.y + dy, -38, 38),
});

/** Five skaters and a goalie. The goalie stays in the crease they defend. */
const side = (puck: Spot, net: 1 | -1): Spot[] => {
  const goalie = { x: net * 83, y: 0 };
  const defense = [
    { x: net * 62, y: -18 },
    { x: net * 62, y: 18 },
  ];
  const forwards = [around(puck, net * 8, 0), around(puck, net * 14, -16), around(puck, net * 14, 16)];
  return [...forwards, ...defense, goalie];
};

/**
 * Two referees and two linesmen, the way a real game is officiated.
 * The lead referee is inside the zone with the puck. The linesmen stay on the blue lines.
 */
export const officialsFor = (puck: Spot): Spot[] => {
  const zone = puck.x > 25 ? 1 : puck.x < -25 ? -1 : 0;
  const board = puck.y >= 0 ? 1 : -1;
  if (zone === 0) {
    return [
      { x: 8, y: -board * 16 },
      { x: -8, y: board * 16 },
      { x: 25, y: -board * 34 },
      { x: -25, y: board * 34 },
    ];
  }
  return [
    { x: zone * 70, y: -board * 16 },
    { x: zone * 18, y: board * 22 },
    { x: zone * 23, y: -board * 36 },
    { x: -zone * 25, y: board * 36 },
  ];
};

export const sightOf = (event?: { x?: number; y?: number }): Sight => {
  const puck = { x: event?.x ?? 0, y: event?.y ?? 0 };
  return { puck, home: side(puck, -1), away: side(puck, 1), officials: officialsFor(puck) };
};
