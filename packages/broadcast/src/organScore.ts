// SPDX-License-Identifier: GPL-3.0-only
// Original short arrangements for the Dynasty rink. See docs/rink-organ.md.
import { finish, silence, unitFrom } from "@blipit/sports-core/sound";

type Note = readonly [at: number, pitch: number, length: number];
type Chord = readonly [at: number, root: number, third?: number];
export interface Tune {
  id: string;
  // One unit is an eighth note. A key is silent for a fraction of its
  // gate to separate repeated notes, even in the shortest two-beat tags.
  beat: number;
  notes: readonly Note[];
  chords: readonly Chord[];
}

const tune = (id: string, beat: number, notes: Note[], chords: Chord[]): Tune => ({
  id,
  beat,
  notes,
  chords,
});

// Two manuals and pedal. The welcome, bench answer, break and last
// cadence quote the same C-E-G-A and G-E-D-C as the menu theme.
export const book = {
  welcome: [
    tune(
      "house",
      0.205,
      [
        [0, 72, 1],
        [1, 76, 1],
        [2, 79, 1],
        [3, 81, 1.5],
        [5, 79, 2],
      ],
      [
        [0, 48],
        [3, 53],
        [5, 48],
      ],
    ),
  ],
  bench: [
    tune(
      "turn",
      0.185,
      [
        [0, 79, 1],
        [1, 76, 1],
        [2, 74, 1],
        [3, 72, 2],
      ],
      [
        [0, 55],
        [3, 48],
      ],
    ),
    tune(
      "boards",
      0.175,
      [
        [0, 72, 1],
        [1, 70, 0.75],
        [2, 72, 1],
        [3.5, 77, 1.5],
      ],
      [
        [0, 48],
        [3.5, 53],
      ],
    ),
    tune(
      "line",
      0.21,
      [
        [0, 64, 1],
        [1.5, 67, 0.65],
        [2.25, 72, 1.75],
      ],
      [
        [0, 48],
        [2.25, 48],
      ],
    ),
  ],
  save: [
    tune(
      "leather",
      0.18,
      [
        [0, 79, 1],
        [1, 84, 0.75],
        [2, 83, 0.65],
        [3, 84, 2],
      ],
      [
        [0, 55],
        [3, 48],
      ],
    ),
    tune(
      "stolen",
      0.178,
      [
        [0, 72, 1],
        [1, 79, 1],
        [2, 76, 1.25],
        [3.5, 79, 1.5],
      ],
      [
        [0, 48],
        [3.5, 48],
      ],
    ),
    tune(
      "wall",
      0.21,
      [
        [0, 74, 0.7],
        [1, 74, 0.7],
        [2, 79, 2],
      ],
      [
        [0, 50],
        [2, 55],
      ],
    ),
  ],
  power: [
    tune(
      "two",
      0.17,
      [
        [0, 67, 0.75],
        [1, 72, 0.75],
        [2, 76, 1],
        [3, 79, 2],
      ],
      [
        [0, 48],
        [3, 48],
      ],
    ),
    tune(
      "point",
      0.175,
      [
        [0, 72, 1],
        [1, 74, 1],
        [2, 76, 1],
        [3, 81, 2],
      ],
      [
        [0, 48],
        [3, 53],
      ],
    ),
  ],
  kill: [
    tune(
      "short",
      0.18,
      [
        [0, 72, 1.5],
        [1.5, 71, 0.5],
        [2, 69, 1],
        [3, 64, 2],
      ],
      [
        [0, 45, 3],
        [3, 52],
      ],
    ),
    tune(
      "box",
      0.18,
      [
        [0, 67, 1],
        [1, 70, 1],
        [2.5, 69, 0.5],
        [3, 67, 2],
      ],
      [
        [0, 43, 3],
        [3, 43, 3],
      ],
    ),
  ],
  rally: [
    tune(
      "lift",
      0.16,
      [
        [0, 72, 0.75],
        [1, 72, 0.75],
        [2, 76, 1],
        [3, 79, 1],
        [4, 84, 2],
      ],
      [
        [0, 48],
        [4, 48],
      ],
    ),
    tune(
      "slot",
      0.18,
      [
        [0, 67, 1],
        [1, 72, 1],
        [2, 76, 1],
        [3, 79, 2],
      ],
      [
        [0, 55],
        [3, 48],
      ],
    ),
    tune(
      "push",
      0.155,
      [
        [0, 70, 1],
        [1, 72, 1],
        [2.5, 74, 0.5],
        [3, 76, 1],
        [4, 79, 2],
      ],
      [
        [0, 46],
        [4, 48],
      ],
    ),
  ],
  goal: [
    tune(
      "net",
      0.155,
      [
        [0, 72, 1],
        [1, 76, 1],
        [2, 79, 1],
        [3, 84, 1],
        [4, 79, 1],
        [5, 84, 2],
      ],
      [
        [0, 48],
        [3, 55],
        [5, 48],
      ],
    ),
    tune(
      "lamp",
      0.18,
      [
        [0, 79, 1],
        [1, 76, 0.75],
        [2, 79, 0.75],
        [3, 81, 1],
        [4, 84, 2],
      ],
      [
        [0, 48],
        [3, 53],
        [4, 48],
      ],
    ),
  ],
  break: [
    tune(
      "flood",
      0.22,
      [
        [0, 72, 2],
        [2, 76, 2],
        [4, 79, 2],
        [6, 81, 2],
        [8, 79, 1],
        [9, 76, 1],
        [10, 74, 2],
        [12, 72, 3],
        [16, 67, 1],
        [17, 69, 1],
        [18, 72, 1],
        [19, 76, 1],
        [20, 79, 3],
      ],
      [
        [0, 48],
        [4, 48],
        [6, 53],
        [8, 48],
        [10, 55],
        [12, 48],
        [16, 53],
        [18, 48],
        [20, 48],
      ],
    ),
    tune(
      "resurface",
      0.208,
      [
        [0, 76, 2],
        [2, 76, 1],
        [3, 79, 1],
        [4, 81, 2],
        [6, 79, 2],
        [8, 76, 2],
        [10, 74, 1],
        [11, 72, 1],
        [12, 67, 3],
        [16, 72, 1],
        [17, 76, 1],
        [18, 79, 1],
        [19, 81, 1],
        [20, 84, 3],
      ],
      [
        [0, 48],
        [4, 53],
        [6, 48],
        [8, 45, 3],
        [10, 50, 3],
        [12, 55],
        [16, 48],
        [19, 53],
        [20, 48],
      ],
    ),
    tune(
      "change",
      0.21,
      [
        [0, 72, 1],
        [1, 76, 1],
        [2, 79, 1],
        [3, 81, 1],
        [4, 79, 1],
        [5, 76, 1],
        [6, 74, 1],
        [7, 72, 2],
      ],
      [
        [0, 48],
        [3, 53],
        [5, 48],
        [6, 55],
        [7, 48],
      ],
    ),
  ],
  win: [
    tune(
      "salute",
      0.18,
      [
        [0, 72, 1],
        [1, 76, 1],
        [2, 79, 2],
        [4, 81, 1],
        [5, 79, 1],
        [6, 76, 1],
        [7, 72, 1],
        [8, 74, 1],
        [9, 77, 1],
        [10, 79, 1],
        [11, 83, 1],
        [12, 84, 4],
      ],
      [
        [0, 48],
        [4, 53],
        [6, 48],
        [8, 55],
        [10, 55],
        [12, 48],
      ],
    ),
  ],
  exit: [
    tune(
      "goodnight",
      0.27,
      [
        [0, 79, 2],
        [2, 76, 1],
        [3, 74, 1],
        [4, 72, 2],
        [6, 67, 1.5],
        [8, 72, 3],
      ],
      [
        [0, 48],
        [2, 45, 3],
        [4, 53],
        [6, 55],
        [8, 48],
      ],
    ),
  ],
};
export type Piece = keyof typeof book;
export const duration = (t: Tune) => {
  const [at, , length] = t.notes[t.notes.length - 1];
  return (at + length) * t.beat + 0.055;
};
export const rate = 24000;
const tau = 2 * Math.PI;
const cycle = 2048;

// Adapted from Legends tone.ts. Keys start at the 16' stop, with each
// drawbar step worth 3 dB. Store one cycle per registration, not one
// full audio clip per tune × key × team.
const drawbars = (stops: string) => {
  const table = new Float32Array(cycle + 1);
  const partials = [1, 3, 2, 4, 6, 8, 10, 12, 16];
  const levels = [...stops].map((s) => (s === "0" ? 0 : 10 ** ((Number(s) - 8) * 0.15)));
  const norm = Math.hypot(...levels);
  for (let h = 0; h < levels.length; h++)
    if (levels[h]) {
      const angle = (tau * partials[h]) / cycle;
      for (let i = 0; i < cycle; i++) table[i] += (Math.sin(i * angle) * levels[h]) / norm;
    }
  return table;
};
const registers = new Map<string, Float32Array>();
const registration = (stops: string) => {
  let table = registers.get(stops);
  if (!table) {
    table = drawbars(stops);
    registers.set(stops, table);
  }
  return table;
};
const read = (table: Float32Array, phase: number) => {
  const i = Math.floor(phase);
  return table[i] + (table[i + 1] - table[i]) * (phase - i);
};

export interface Performance {
  tune: Tune;
  transpose: number;
  lead: string;
  seed: string;
  bright: boolean;
}

export function renderOrgan({ tune, transpose, lead, seed, bright }: Performance) {
  const out = silence(duration(tune), rate);
  const manual = registration(lead),
    chord = registration("005432000"),
    pedal = registration("807200000");
  const hit = registration("000080000");
  const drift = (id: string) => unitFrom(seed + "|" + id);
  const play = (table: Float32Array, pitch: number, at: number, gate: number, level: number) => {
    const start = Math.round(rate * at);
    const step = (cycle * 220 * 2 ** ((pitch + transpose - 69) / 12)) / rate;
    const release = Math.floor(rate * 0.034);
    const end = Math.max(0.04, gate - 0.021) * rate + release;
    const leadKey = table === manual;
    let phase = 0;
    const strike = rate * 0.07;
    for (let i = 0; i < end && start + i < out.length; i++) {
      const amp = Math.min(1, i / (rate * 0.006), (end - i) / release);
      let tone = read(table, phase);
      if (leadKey && i < strike) tone += read(hit, phase) * 0.22 * (1 - i / strike) ** 2;
      out[start + i] += level * amp * tone;
      phase += step;
      if (phase >= cycle) phase -= cycle;
    }
  };
  tune.notes.forEach(([at, pitch, len], i) => {
    const late = 0.003 + 0.009 * drift("right" + i);
    play(manual, pitch, at * tune.beat + late, len * tune.beat - late, 1);
  });
  tune.chords.forEach(([at, root, third = 4], i) => {
    const last = i === tune.chords.length - 1;
    const space = last
      ? duration(tune) - 0.055 - at * tune.beat
      : (tune.chords[i + 1][0] - at) * tune.beat;
    const gate = last ? space * 0.94 : Math.min(space * 0.9, 0.37);
    play(pedal, root, at * tune.beat + 0.004 * drift("foot" + i), gate, 0.76);
    for (const interval of [third, 7, 12]) {
      const spread = 0.007 + 0.01 * drift("left" + i + "-" + interval);
      play(chord, root + interval, at * tune.beat + spread, gate - spread, 0.33);
    }
  });

  // A rotary cabinet speeds up into the final chord. Sample one
  // continuous performance, so chord and melody share the same motion.
  let angle = tau * drift("rotor");
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    angle += (tau / rate) * (bright ? 6.1 : 1.2 + 4.9 * t * t);
    const rotor = Math.sin(angle);
    // The high speaker travels toward and away from the listener. Moving
    // the read head several samples over one turn gives a gentle Doppler
    // shift and keeps held keys from sounding like a static test tone.
    const time = i + 4.2 * Math.cos(angle) + 4.25;
    const cabinet = time + 1 < out.length ? read(out, time) : 0;
    out[i] =
      Math.tanh((0.55 * out[i] + 0.45 * cabinet) * 0.62) * (0.82 + 0.18 * t) * (1 + 0.13 * rotor);
  }
  return finish(out, rate, bright ? 0.54 : 0.48);
}
