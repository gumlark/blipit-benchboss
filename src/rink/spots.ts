/** Where the puck, the skaters, and the officials are for one play. Feet, center ice is 0,0. */

export type Spot = { x: number; y: number };

export type Sight = {
  puck: Spot;
  home: Spot[];
  away: Spot[];
  officials: Spot[];
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

const at = (x: number, y: number): Spot => ({ x: clamp(x, -94, 94), y: clamp(y, -38, 38) });

/**
 * Home defends x=-83. Away defends x=83.
 * Index 5 is the goalie and does not leave the crease.
 * The other five are a set: the team in its own zone stays between the puck and the net,
 * and the team attacking leaves its defense back of the play.
 */
const side = (puck: Spot, net: 1 | -1): Spot[] => {
  const goalie = { x: net * 83, y: 0 };
  const neutral = Math.abs(puck.x) < 25;
  const defending = Math.sign(puck.x) === net;
  if (neutral) {
    return [
      at(net * -6, puck.y * 0.25),
      at(net * -14, -18),
      at(net * -14, 18),
      at(net * -42, -14),
      at(net * -42, 14),
      goalie,
    ];
  }
  if (defending) {
    const between = puck.x * 0.4 + net * 83 * 0.6;
    return [
      at(puck.x + net * 4, puck.y * 0.2),
      at(puck.x + net * 2, -14),
      at(puck.x - net * 8, 16),
      at(between, -12),
      at(between, 12),
      goalie,
    ];
  }
  return [
    at(puck.x + net * 8, puck.y * 0.15),
    at(puck.x + net * 4, -15),
    at(puck.x + net * 18, 12),
    at(net * -6, -16),
    at(net * 10, 16),
    goalie,
  ];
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
