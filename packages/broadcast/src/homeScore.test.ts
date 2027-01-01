import { expect, it } from "vitest";
import { Player } from "../test/musicPlayer";
it("arranges continuous stereo music with a quieter bridge, headroom, and overlapping loop tails", async () => {
  const { arrangeMusic } = await import("./homeScore");
  const stages = arrangeMusic(new Player() as unknown as BaseAudioContext);
  let stage = stages.next(),
    yields = 0;
  while (!stage.done) {
    yields++;
    stage = stages.next();
  }
  expect(yields).toBeGreaterThanOrEqual(16);
  const music = stage.value;
  expect(music.duration).toBe(64);
  const l = music.getChannelData(0),
    r = music.getChannelData(1);
  let peak = 0,
    difference = 0;
  const power = new Float64Array(64);
  for (let i = 0; i < l.length; i++) {
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
    power[Math.floor(i / music.sampleRate)] += l[i] ** 2 + r[i] ** 2;
    difference += Math.abs(l[i] - r[i]);
  }
  expect(peak).toBeLessThan(0.9);
  expect(Math.min(...power)).toBeGreaterThan(10);
  expect(difference / l.length).toBeGreaterThan(0.01);
  expect(power[40]).toBeLessThan(power[48]);
  for (const channel of [l, r])
    expect(Math.abs(channel[0] - channel[channel.length - 1])).toBeLessThan(0.01);
});

it("keeps the Legends tune on the right beats and preserves the lift back to the rink organ", async () => {
  const { score, theme } = await import("./homeScore");
  expect(theme.map(([, , pitch]) => pitch)).toEqual([
    72, 76, 79, 81, 79, 76, 74, 72, 76, 76, 79, 81, 79, 76, 74, 72, 67,
  ]);
  expect(theme.map(([beat]) => beat)).toEqual([
    0, 1, 2, 3, 4, 4.5, 5, 6, 8, 9, 9.5, 10, 11, 12, 13, 13.5, 14,
  ]);
  const notes = score();
  for (const at of [0, 16, 88, 104]) {
    for (const [beat, length, n] of theme) {
      expect(
        notes.some(
          (x) =>
            x.part === "organ" &&
            x.beat === at + beat &&
            x.pitch === n - 12 + (at === 104 ? 2 : 0) &&
            x.length === length,
        ),
      ).toBe(true);
    }
  }
  expect(notes.filter((x) => x.part === "organ" && x.beat >= 56 && x.beat < 88)).toHaveLength(0);
});
