/** Keyed draw. The same seed and key always return the same number in [0, 1). */

const mix = (hash: number, value: number): number => {
  let k = Math.imul(value, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  const h = hash ^ Math.imul(k, 0x1b873593);
  return (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0;
};

const finish = (hash: number): number => {
  let h = hash;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

export type DrawKey = readonly (string | number)[];

export const draw = (seed: number, key: DrawKey): number => {
  let h = mix(0x9747b28c, seed | 0);
  for (const part of key) {
    if (typeof part === "number") h = mix(h, part | 0);
    else for (let i = 0; i < part.length; i++) h = mix(h, part.charCodeAt(i));
    h = mix(h, 0x5f);
  }
  return finish(h) / 4294967296;
};

export const hashSeed = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

/** A stream of draws. Adding a call changes later draws; projections pass explicit keys instead. */
export const rngFor = (seed: number): (() => number) => {
  let i = 0;
  return () => draw(seed, ["r", i++]);
};
