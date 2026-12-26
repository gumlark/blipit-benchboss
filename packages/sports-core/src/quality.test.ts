import { afterEach, expect, it, vi } from "vitest";
import { autoQuality, pixelLimits, qualities, resolveQuality, stageDetail } from "./quality";

afterEach(() => vi.unstubAllGlobals());

it("uses Legends device thresholds and always honors explicit quality", () => {
  expect(qualities).toEqual(["Auto", "Low", "Medium", "High", "Ultra"]);
  expect(autoQuality(5, true)).toBe("Low");
  expect(autoQuality(6, true)).toBe("Medium");
  expect(autoQuality(7, false)).toBe("Medium");
  expect(autoQuality(8, false)).toBe("High");
  vi.stubGlobal("navigator", { hardwareConcurrency: 4 });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  expect(qualities.map(resolveQuality)).toEqual(["Low", "Low", "Medium", "High", "Ultra"]);
  vi.stubGlobal("navigator", undefined);
  vi.stubGlobal("matchMedia", undefined);
  expect(resolveQuality("Auto")).toBe("Medium");
});

const gpu = { width: 16384, height: 16384 };

it("keeps manual resolution fixed at each tier on standard and high-density displays", () => {
  for (const [tier, ratios] of [
    ["Low", [0.75, 0.75, 0.75]],
    ["Medium", [1, 1.25, 1.25]],
    ["High", [1, 2, 2]],
    ["Ultra", [1.5, 2, 3]],
  ] as const) {
    ratios.forEach((expected, i) => {
      expect(pixelLimits(tier, false, i + 1, 960, 540, gpu)).toEqual({
        min: expected,
        max: expected,
      });
    });
  }
});

it("keeps automatic adaptation within the device tier and GPU budget", () => {
  for (const [level, max] of [
    ["Low", 0.75],
    ["Medium", 1.25],
    ["High", 1.65],
  ] as const) {
    expect(pixelLimits(level, true, 3, 960, 540, gpu)).toEqual({ min: 0.65, max });
  }
  expect(pixelLimits("High", true, 2, 7680, 4320, gpu)).toEqual({ min: 0.5, max: 0.5 });
  expect(pixelLimits("Medium", true, NaN, 960, 540, gpu).max).toBe(1);
});

it("bounds the drawing buffer by both GL dimensions and the 4K pixel count", () => {
  for (const [width, height] of [
    [3840, 2160],
    [2160, 3840],
    [960, 1280],
    [5000, 200],
  ]) {
    for (const limit of [gpu, { width: 2048, height: 1024 }]) {
      const { min, max } = pixelLimits("Ultra", false, 3, width, height, limit);
      expect(min).toBe(max);
      expect(Math.floor(max * width)).toBeLessThanOrEqual(limit.width);
      expect(Math.floor(max * height)).toBeLessThanOrEqual(limit.height);
      expect(Math.floor(max * width) * Math.floor(max * height)).toBeLessThanOrEqual(3840 * 2160);
    }
  }
  expect(pixelLimits("Ultra", false, 3, 3840, 2160, gpu).max).toBe(1);
});

it("switches crowd and effects independently and respects motion and seat settings", () => {
  expect(stageDetail("Low", false, false, false)).toEqual({ richCrowd: false, effects: false });
  expect(stageDetail("Medium", false, false, false)).toEqual({ richCrowd: false, effects: true });
  for (const level of ["High", "Ultra"] as const) {
    expect(stageDetail(level, false, false, false)).toEqual({ richCrowd: true, effects: true });
    expect(stageDetail(level, false, false, true)).toEqual({ richCrowd: true, effects: false });
  }
  expect(stageDetail("High", true, false, false)).toEqual({ richCrowd: false, effects: false });
  expect(stageDetail("Low", true, true, false)).toEqual({ richCrowd: true, effects: false });
});
