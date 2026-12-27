// SPDX-License-Identifier: GPL-3.0-only
// First Shift. Theme, thirds, bridge and chord voicings from gumlark/blipit-legends
// scripts/music/score.py. See docs/hockey-music.md for the recording and credits.

export type Part =
  "organ" | "bass" | "cello" | "viola" | "violin" | "horn" | "harp" | "bell" | "timpani";
type Line = readonly (readonly [beat: number, length: number, pitch: number])[];
type Changes = readonly (readonly [
  beat: number,
  length: number,
  bass: number,
  low: number,
  mid: number,
  high: number,
])[];

// Each phrase is four bars. Keep the original attacks and note lengths.
export const theme: Line = [
  [0, 0.9, 72],
  [1, 0.9, 76],
  [2, 0.9, 79],
  [3, 0.95, 81],
  [4, 0.47, 79],
  [4.5, 0.47, 76],
  [5, 0.95, 74],
  [6, 1.9, 72],
  [8, 0.9, 76],
  [9, 0.45, 76],
  [9.5, 0.45, 79],
  [10, 0.95, 81],
  [11, 0.95, 79],
  [12, 0.95, 76],
  [13, 0.45, 74],
  [13.5, 0.45, 72],
  [14, 1.95, 67],
];
const below = [67, 72, 76, 77, 76, 72, 71, 69, 72, 71, 76, 77, 76, 72, 71, 69, 62];
const chords: Changes = [
  [0, 3, 48, 55, 60, 64],
  [3, 1, 53, 57, 60, 65],
  [4, 1, 55, 55, 60, 64],
  [5, 1, 47, 55, 59, 62],
  [6, 1, 45, 57, 60, 64],
  [7, 1, 43, 57, 60, 64],
  [8, 1, 45, 57, 60, 64],
  [9, 1, 40, 55, 59, 64],
  [10, 1, 41, 57, 60, 65],
  [11, 1, 40, 55, 60, 67],
  [12, 1, 43, 55, 60, 64],
  [13, 1, 38, 57, 60, 65],
  [14, 2, 43, 55, 59, 62],
];
const middle: Line = [
  [0, 1.45, 72],
  [1.5, 0.45, 69],
  [2, 0.95, 72],
  [3, 0.95, 77],
  [4, 1.45, 76],
  [5.5, 0.45, 74],
  [6, 1.95, 72],
  [8, 1.45, 74],
  [9.5, 0.45, 72],
  [10, 0.95, 74],
  [11, 0.95, 77],
  [12, 2.9, 76],
  [15, 0.95, 72],
  [16, 1.45, 81],
  [17.5, 0.45, 79],
  [18, 0.95, 76],
  [19, 0.95, 72],
  [20, 1.45, 77],
  [21.5, 0.45, 76],
  [22, 0.95, 77],
  [23, 0.95, 81],
  [24, 1.45, 78],
  [25.5, 0.45, 76],
  [26, 0.95, 78],
  [27, 0.95, 81],
  [28, 1.95, 83],
  [30, 1.95, 86],
];
const middleChords: Changes = [
  [0, 4, 41, 57, 60, 65],
  [4, 4, 40, 55, 60, 64],
  [8, 4, 38, 57, 62, 65],
  [12, 4, 36, 55, 60, 64],
  [16, 4, 45, 57, 60, 64],
  [20, 4, 41, 57, 60, 65],
  [24, 4, 42, 57, 60, 62],
  [28, 4, 43, 59, 62, 65],
];

// An answering phrase for the arena organist. The last two bars strip
// everything back to cello, keys and a pedal C, handing off into F.
const answer: Line = [
  [0, 0.7, 60],
  [0.75, 0.22, 60],
  [1, 0.95, 64],
  [2, 1.6, 67],
  [4, 0.7, 65],
  [4.75, 0.22, 65],
  [5, 0.95, 69],
  [6, 1.6, 72],
  [8, 0.9, 71],
  [9, 0.4, 72],
  [9.5, 0.8, 74],
  [10.5, 0.4, 67],
  [11, 0.9, 71],
  [12, 1.5, 72],
  [13.5, 0.45, 71],
  [14, 1.8, 69],
  [16, 1.4, 67],
  [17.5, 0.46, 64],
  [18, 1.8, 60],
  [20, 1.3, 62],
  [21.5, 0.46, 64],
  [22, 1.85, 67],
];
const reply: Changes = [
  [0, 4, 36, 55, 60, 64],
  [4, 4, 41, 57, 60, 65],
  [8, 4, 43, 55, 59, 62],
  [12, 4, 45, 57, 60, 64],
  [16, 4, 40, 55, 60, 64],
  [20, 4, 36, 55, 58, 64],
];

type Note = { part: Part; pitch: number; beat: number; length: number; level: number; pan: number };
export const seconds = 64; // 30 bars at 112.5 bpm
const beats = 120;
export function score() {
  const notes: Note[] = [];
  function play(part: Part, pitch: number, beat: number, length: number, level: number, pan = 0) {
    notes.push({ part, pitch, beat, length, level, pan });
  }
  function backing(at: number, changes: Changes, strength: number, shift = 0) {
    for (const [b, d, root, a, m, h] of changes) {
      const t = at + b,
        n = root + shift;
      play("bass", n >= 42 ? n - 12 : n, t, d * 0.93, 0.039 * strength);
      play("cello", n, t + 0.012, d * 0.97, 0.028 * strength, 0.34);
      play("viola", a + shift, t, d * 0.97, 0.024 * strength, -0.44);
      play("viola", m + shift, t + 0.018, d * 0.97, 0.021 * strength, 0.24);
      play("violin", h + shift, t + 0.008, d * 0.97, 0.021 * strength, -0.32);
      if (d >= 3) {
        // Rolling figure with room for the lead. Short strokes on the
        // offbeats give the faster passages their alternating skate pulse.
        const arpeggio = [a - 12, m - 12, h - 12, a, m, h, a + 12, h];
        for (let j = 0; j < d * 2; j++)
          play("harp", arpeggio[j] + shift, t + j / 2 + 0.014, 1.2, j % 2 ? 0.012 : 0.017, -0.36);
      } else if (at > 0 && t < 116) {
        play("harp", m + shift, t + 0.51, 0.67, 0.016 * strength, -0.33);
      }
    }
  }
  // Three statements in C, then the same upward key change as Legends.
  for (const at of [0, 16, 88, 104]) {
    const lift = at === 104,
      shift = lift ? 2 : 0;
    const end: Changes =
      at === 88
        ? [[14, 2, 45, 57, 61, 64]]
        : lift
          ? [
              [14, 1, 46, 53, 58, 62],
              [15, 1, 41, 53, 57, 60],
            ]
          : chords.slice(-1);
    // In D the final two chords are C then G, leading home to the loop.
    backing(at, [...chords.slice(0, -1), ...end], at === 0 ? 0.78 : 1, shift);
    for (const [i, [b, d, n]] of theme.entries()) {
      const p = n + shift,
        t = at + b;
      const level = b === 0 || b === 6 || b === 10 ? 1.06 : d < 0.5 ? 0.86 : 1;
      const harmony = b === 14 && (lift || at === 88) ? 64 : below[i] + shift;
      play("organ", p - 12, t, d, (at === 16 ? 0.032 : 0.065) * level, 0.06);
      play("organ", harmony - 12, t + 0.012, d * 0.92, 0.024 * level, 0.24);
      if (at !== 0) {
        play("violin", p, t + 0.01, d, 0.037 * level, -0.25);
        play("horn", p - 12, t, d, (lift ? 0.041 : 0.033) * level, -0.12);
      }
      if (lift || b === 0 || b === 6 || b === 14) play("bell", p, t, 1.45, 0.0048 * level, 0.36);
    }
    // Short lower-manual replies between the held notes. Leave the
    // opening sparse and give the returning theme a little more push.
    for (const b of at === 0
      ? [6.5, 7.5, 14.5, 15.5]
      : [0.5, 1.5, 2.5, 3.5, 6.5, 7.5, 8.5, 10.5, 12.5, 13.5]) {
      const change = chords.find(([beat, d]) => beat <= b && b < beat + d)!;
      for (const n of change.slice(3)) play("organ", n + shift, at + b + 0.012, 0.2, 0.024, 0.15);
    }
    if (at !== 0) {
      for (const [b, n] of [
        [0, 48],
        [6, 45],
        [8, 45],
        [12, 43],
        [14, lift ? 46 : at === 88 ? 45 : 43],
      ]) {
        play("timpani", n + shift, at + b, 1.5, lift ? 0.055 : 0.04);
      }
    }
  }
  backing(32, reply, 0.72);
  for (const [b, d, n] of answer) {
    play(b < 8 ? "horn" : b < 16 ? "organ" : "cello", n, 32 + b, d, 0.062, -0.12);
    if (b < 8) play("organ", n + 12, 32 + b + 0.018, d, 0.021, 0.31);
  }
  for (const b of [2.5, 3, 3.5, 6.5, 7, 7.5, 10.5, 11.5, 14.5, 15.5]) {
    for (const n of reply[Math.floor(b / 4)].slice(3)) play("organ", n, 32 + b, 0.24, 0.034, 0.27);
  }
  backing(56, middleChords, 0.61);
  for (const [b, d, n] of middle) {
    play("violin", n, 56 + b, d, b < 16 ? 0.03 : 0.044, -0.14);
    play(b < 16 ? "cello" : "horn", n - 12, 56 + b, d, b < 16 ? 0.025 : 0.038, 0.21);
  }
  // A quiet roll under the dominant leading back to the organ.
  for (let i = 0; i < 8; i++) play("timpani", 43, 86 + i / 4, 0.35, 0.006 + i * 0.003, 0.08);
  return notes.sort((a, b) => a.beat - b.beat);
}

const tau = 2 * Math.PI;

// The same drawbar registration in both versions. For a cold offline start,
// plucked keys, a pedal bass and soft strings can stand in for the recordings.
function synth(part: Part, pitch: number, rate: number, size: number) {
  const data = new Float32Array(size),
    hz = 440 * 2 ** ((pitch - 69) / 12);
  for (let i = 0; i < size; i++) {
    const t = i / rate,
      p = tau * hz * t;
    if (part === "organ") {
      // Low drawbar, fifth and octave with rotor drift, third-harmonic
      // percussion on the attack and a slight air pulse from the cabinet.
      const rotor = Math.sin(t * tau * 1.07 + pitch * 0.3);
      const q = p + 0.27 * rotor;
      data[i] =
        (1 + 0.054 * rotor) *
        (0.25 * Math.sin(q / 2) +
          0.21 * Math.sin(q * 1.5) +
          Math.sin(q) +
          0.56 * Math.sin(2 * q) +
          (0.26 + 0.64 * Math.exp(-21 * t)) * Math.sin(3 * q) +
          0.12 * Math.sin(4 * q) +
          0.066 * Math.sin(6 * q));
    } else if (part === "timpani") {
      data[i] =
        (Math.sin(p + 0.8 * (1 - Math.exp(-55 * t))) +
          0.41 * Math.sin(1.49 * p) +
          0.26 * Math.sin(2.04 * p)) *
        Math.exp(-5 * t);
    } else if (part === "harp" || part === "bell") {
      data[i] =
        (Math.sin(p) + 0.36 * Math.sin(p * (part === "bell" ? 2.76 : 2.003)) * Math.exp(-7 * t)) *
        Math.exp(-3 * t);
    } else {
      const q = p + Math.sin(29 * t + pitch) * 0.085;
      data[i] =
        Math.sin(q) +
        0.26 * Math.sin(2.003 * q) +
        0.14 * Math.sin(2.999 * q) +
        0.22 * Math.sin(1.005 * p);
    }
  }
  return data;
}

type Sample = { wave: Float32Array; lead: number };
type Orchestra = (part: Exclude<Part, "organ">, pitch: number, size: number) => Sample;

/** The build renders with recordings. The device can play the same score with
 * generated instruments if its file is unavailable. Yield between voices. */
export function* arrangeMusic(ctx: BaseAudioContext, orchestra?: Orchestra) {
  const rate = orchestra ? 48000 : 24000,
    length = rate * seconds;
  const buffer = ctx.createBuffer(2, length, rate);
  const left = buffer.getChannelData(0),
    right = buffer.getChannelData(1);
  const waves = new Map<string, Sample>();
  const samples = (value: number) => Math.round((value * rate * seconds) / beats);
  const notes = score();
  const lengths = new Map<string, number>();
  for (const { part, pitch, length } of notes) {
    const key = part + pitch;
    lengths.set(key, Math.max(lengths.get(key) ?? 0, length));
  }
  let lastYield = 0;
  for (const { part, pitch, beat, length: duration, level, pan } of notes) {
    const plucked = part === "harp" || part === "bell" || part === "timpani";
    const attack = Math.round(
      rate * (part === "organ" ? 0.006 : plucked || orchestra ? 0.002 : 0.073),
    );
    const release = Math.round(rate * (part === "organ" ? 0.057 : plucked ? 0.35 : 0.21));
    const id = part + pitch;
    let sample = waves.get(id);
    if (!sample) {
      const size = samples(lengths.get(id)!) + release;
      sample =
        orchestra && part !== "organ"
          ? orchestra(part, pitch, size)
          : { wave: synth(part, pitch, rate, size), lead: 0 };
      waves.set(id, sample);
      yield;
    }
    const { wave, lead } = sample;
    const end = Math.min(wave.length, samples(duration) + release + lead);
    let j = (samples(beat) + length - lead) % length;
    for (let i = 0; i < end; i++) {
      const v = wave[i] * level * Math.min(1, i / attack, (end - i) / release);
      left[j] += v * (1 - pan);
      right[j] += v * (1 + pan);
      if (++j === length) j = 0;
    }
    if (beat >= lastYield + 3) {
      lastYield = beat;
      yield;
    }
  }
  // A soft reflection off the far boards. Carry the decay over the first
  // bar so the loop never cuts a note or jumps to silence.
  for (const [channel, delay] of [
    [left, 0.077],
    [right, 0.103],
  ] as const) {
    const offset = Math.round(rate * delay);
    for (let i = length - 1; i >= 0; i--) channel[(i + offset) % length] += channel[i] * 0.19;
    yield;
  }
  return buffer;
}
