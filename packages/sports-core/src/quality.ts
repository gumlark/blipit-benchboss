/** Safe to import from preferences without loading the renderer. */
export const qualities = ["Auto", "Low", "Medium", "High", "Ultra"] as const;
export type Quality = (typeof qualities)[number];
export type QualityLevel = Exclude<Quality, "Auto">;

/** Match Legends' initial device tiers. Auto can then lower resolution at runtime. */
export function autoQuality(
  cores = globalThis.navigator?.hardwareConcurrency || 4,
  coarse = globalThis.matchMedia?.("(pointer: coarse)").matches ?? false,
): QualityLevel {
  if (coarse) return cores < 6 ? "Low" : "Medium";
  return cores < 8 ? "Medium" : "High";
}

export function resolveQuality(quality: Quality): QualityLevel {
  return quality === "Auto" ? autoQuality() : quality;
}

export type BufferLimit = { width: number; height: number };

/** Cap both dimensions and total samples before allocating a multisampled drawing buffer. */
export function pixelLimits(
  level: QualityLevel,
  adaptive: boolean,
  pixelRatio: number,
  width: number,
  height: number,
  limit: BufferLimit,
) {
  const native = Number.isFinite(pixelRatio) && pixelRatio > 0 ? pixelRatio : 1;
  const requested = {
    Low: 0.75,
    Medium: Math.min(native, 1.25),
    High: Math.min(native, adaptive ? 1.65 : 2),
    Ultra: Math.min(3, Math.max(1.5, native)),
  }[level];
  const max = Math.min(
    requested,
    limit.width / width,
    limit.height / height,
    Math.sqrt((3840 * 2160) / (width * height)),
  );
  return { min: adaptive ? Math.min(0.65, max) : max, max };
}

/** Keep nearby spectators detailed when the viewer is in the stands. */
export function stageDetail(
  level: QualityLevel,
  struggling: boolean,
  seated: boolean,
  reduced: boolean,
) {
  return {
    richCrowd: seated || (!struggling && (level === "High" || level === "Ultra")),
    effects: level !== "Low" && !struggling && !reduced,
  };
}
