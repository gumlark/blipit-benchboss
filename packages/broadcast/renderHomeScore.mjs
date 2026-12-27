// SPDX-License-Identifier: GPL-3.0-only
// node packages/broadcast/renderHomeScore.mjs <VSCO-2-CE SFZ root> <output.mp3>
// See docs/hockey-music.md. Node 24 reads the TypeScript score directly.
import { argv } from "node:process";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { arrangeMusic } from "./src/homeScore.ts";

const [, , root, output] = argv;
if (!root || !output) throw Error("Supply the VSCO root and the output .mp3 path.");
const rate = 48000;
const maps = {
  cello: ["CelloEnsSusVib", [36, 40, 43, 47, 50, 53, 57, 60, 64, 67, 71]],
  bass: ["ContrabassSusVB", [31, 36, 40, 45]],
  viola: ["ViolaEnsSusVib", [48, 52, 55, 59, 62, 65, 69, 72]],
  violin: ["ViolinEnsSusVib", [59, 62, 66, 69, 72, 76, 79, 83, 86]],
  horn: ["FHornSus", [43, 50, 53, 57, 60, 74]],
  bell: ["Glockenspiel", [67, 72, 79, 84, 91]],
  harp: ["Harp", [48, 55, 62, 69, 76, 83, 89]],
  timpani: ["Timpani", [42, 46, 49]],
};

const bank = new Map();
// Pick the low-velocity sample from the pinned map. Read and measure it once.
function instrument(name, key) {
  const id = name + key;
  if (bank.has(id)) return bank.get(id);
  const map = readFileSync(join(root, name + ".sfz"), "utf8");
  const directory = map
    .match(/^default_path=(.+)$/m)[1]
    .trim()
    .replaceAll("\\", "/");
  const region = map
    .split("<region>")
    .find((r) => Number(r.match(/^pitch_keycenter=(\d+)/m)?.[1]) === key);
  const file = join(root, directory, region.match(/^sample=(.+)$/m)[1].trim());
  const wav = execFileSync(
    "ffmpeg",
    ["-v", "error", "-i", file, "-t", "4", "-ac", "1", "-ar", String(rate), "-f", "f32le", "-"],
    { maxBuffer: 4 * 1024 * 1024 },
  );
  const data = new Float32Array(wav.buffer, wav.byteOffset, wav.byteLength / 4);
  const window = rate / 100;
  const levels = [];
  for (let offset = 0; offset + window < data.length && offset < rate * 2; offset += window) {
    let energy = 0;
    for (let i = 0; i < window; i++) energy += data[offset + i] ** 2;
    levels.push(Math.sqrt(energy / window));
  }
  const peak = [...levels].sort((a, b) => a - b)[Math.floor(0.97 * levels.length)];
  if (!(peak > 1e-6)) throw Error("Silent note " + file);
  const attack = window * levels.findIndex((rms) => rms >= peak * 0.44);
  const sample = { data, peak, attack };
  bank.set(id, sample);
  return sample;
}

function sample(part, pitch, size) {
  const [name, keys] = maps[part];
  const key = keys.reduce((a, b) => (Math.abs(pitch - a) <= Math.abs(pitch - b) ? a : b));
  const { data, peak, attack } = instrument(name, key);
  const step = 2 ** ((pitch - key) / 12);
  // Anticipate the slower bow attacks. Keep transients on the beat.
  const lead = Math.round(Math.min(rate * 0.145, attack / step));
  const gain = (part === "harp" || part === "bell" || part === "timpani" ? 0.57 : 0.75) / peak;
  const wave = new Float32Array(Math.min(size + lead, Math.floor((data.length - 1) / step)));
  for (let i = 0; i < wave.length; i++) {
    const index = i * step,
      left = Math.floor(index);
    wave[i] = gain * (data[left] + (data[left + 1] - data[left]) * (index - left));
  }
  return { wave, lead };
}

const render = arrangeMusic(
  {
    createBuffer(channels, length, hz) {
      if (hz !== rate || channels !== 2) throw Error("Check sample rate and channel layout.");
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: (i) => data[i], length };
    },
  },
  sample,
);
let step = render.next();
while (!step.done) step = render.next();
const buffer = step.value;
const left = buffer.getChannelData(0),
  right = buffer.getChannelData(1);
const mix = new Float32Array(buffer.length * 2);

// Small diffuse, damped return after the score's first reflections. Run a
// second pass so the reverb is already there on the first sample of the loop.
const taps = [2381, 2803, 3169, 3727, 4099, 4673, 5333, 6143].map((n) => new Float32Array(n));
const states = new Float64Array(taps.length);
for (let i = 0; i < buffer.length * 2; i++) {
  const at = i % buffer.length;
  let l = left[at],
    r = right[at];
  for (let k = 0; k < taps.length; k++) {
    const tap = taps[k],
      j = i % tap.length;
    states[k] += (tap[j] - states[k]) * 0.56;
    tap[j] = (k % 2 ? left[at] : right[at]) + 0.62 * states[k];
    if (k % 2) r += 0.105 * states[k];
    else l += 0.105 * states[k];
  }
  mix[at * 2] = l;
  mix[at * 2 + 1] = r;
}

execFileSync(
  "ffmpeg",
  [
    "-y",
    "-v",
    "error",
    "-f",
    "f32le",
    "-ar",
    String(rate),
    "-ac",
    "2",
    "-i",
    "-",
    "-af",
    "highpass=f=33,equalizer=f=340:t=q:w=0.8:g=-1.8,highshelf=f=4000:g=1.5,volume=3.25dB",
    "-map_metadata",
    "-1",
    "-c:a",
    "libmp3lame",
    "-b:a",
    "112k",
    output,
  ],
  { input: Buffer.from(mix.buffer) },
);
