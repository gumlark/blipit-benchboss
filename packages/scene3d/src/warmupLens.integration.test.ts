import { expect, it } from "vitest";
import { frame, start } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import { changedLineup, warmupLens, type WarmupShot } from "./warmupLens";

const live = { camera: "Director", reduced: false };
function shot(x: number, cut = "skate"): WarmupShot {
  return { eye: [x, 7, 40 - x], target: [x * 2, 4, x], fov: 38 - x, cut };
}
function warm(x: number, cut?: string) {
  return { ...live, warmup: shot(x, cut) };
}

it("tracks skaters between 5 Hz samples without restarting motion on a React redraw", () => {
  const lens = warmupLens();
  expect(lens.update(warm(0), false, false).handoff).toBe(true);
  expect(lens.sample(0)).toEqual(shot(0));
  expect(lens.update(warm(2), true, false).handoff).toBe(false);
  expect(lens.sample(0.25)).toMatchObject({ eye: [0.5, 7, 39.5], target: [1, 4, 0.5], fov: 37.5 });
  expect(lens.update(warm(2), false, false).redraw).toBe(false);
  expect(lens.sample(0.5)).toMatchObject({ eye: [1, 7, 39], target: [2, 4, 1], fov: 37 });
  lens.update(warm(2), true, false);
  expect(lens.sample(0.25)).toMatchObject({ eye: [2, 7, 38] });
});

it("snaps on an angle change or seek and hands back to live even on the same tick", () => {
  const lens = warmupLens();
  lens.update(warm(4), false, false);
  expect(lens.update(warm(-8, "net"), true, false).handoff).toBe(false);
  expect(lens.sample(0)).toEqual(shot(-8, "net"));
  lens.update(warm(1, "net"), true, true);
  expect(lens.sample(0)).toEqual(shot(1, "net"));
  expect(lens.update(live, false, false)).toMatchObject({ redraw: true, handoff: true });
  expect(lens.sample(0.6)).toBeUndefined();
  expect(lens.update(live, false, false).redraw).toBe(false);
});

it("holds every warmup cut for reduced motion, restoring tracking on toggle", () => {
  const lens = warmupLens();
  lens.update({ ...warm(1), reduced: true }, false, false);
  lens.update({ ...warm(4), reduced: true }, true, false);
  expect(lens.sample(1)).toEqual(shot(1));
  lens.update({ ...warm(7, "net"), reduced: true }, true, false);
  expect(lens.sample(0.1)).toEqual(shot(7, "net"));
  lens.update(warm(8, "net"), false, false);
  lens.update(warm(10, "net"), true, false);
  expect(lens.sample(0.5)?.eye[0]).toBe(9);
});

it("preserves exact cover framing and redraws an idle camera when only the still changes", () => {
  const lens = warmupLens();
  const first = shot(2);
  const second = shot(14);
  lens.update({ ...live, still: first }, false, false);
  expect(lens.sample(0.8)).toBe(first);
  expect(lens.update({ ...live, still: second }, false, false).redraw).toBe(true);
  expect(lens.sample(0)).toBe(second);
  expect(lens.update(live, false, false)).toMatchObject({ redraw: true, leavingStill: true });
  expect(lens.sample(0)).toBeUndefined();
});

it("leaves first-person, seat and free cameras in control when selected", () => {
  const lens = warmupLens();
  lens.update(warm(4), false, false);
  for (const camera of ["Free", "Seat · center", "Home goalie"]) {
    lens.update({ ...warm(2), camera }, true, false);
    expect(lens.sample(0.5)).toBeUndefined();
  }
});

it("redraws a paused warmup for a replacement starter and preserves tick-zero refresh", () => {
  const [away, home] = makeLeague("open");
  const opening = frame(start(away, home, "starter"));
  const paused = { ...opening, tick: 33 };
  const replacement = structuredClone(paused);
  const id = away.players.findIndex((_, i) => !paused.players.some((p) => p.i === i));
  replacement.players[0].i = id;
  expect(changedLineup(opening, opening)).toBe(false);
  expect(changedLineup(opening, structuredClone(opening))).toBe(true);
  expect(changedLineup(paused, structuredClone(paused))).toBe(false);
  expect(changedLineup(paused, replacement)).toBe(true);
  expect(changedLineup(paused, { ...replacement, tick: 34 })).toBe(false);
  expect(changedLineup(paused, { ...paused, players: paused.players.slice(1) })).toBe(true);
});
