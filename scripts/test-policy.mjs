// Hockey adaptation of Legends' testTimes.ts and check-spec-sizes.mjs.
export const integration = (file) => /\.integration\.test\.tsx?$/.test(file);
export const limit = (file) => (integration(file) ? 60_000 : 45_000);

export function checkSpec(path, source) {
  const lines = source.trimEnd().split("\n").length;
  if (lines >= 900) throw new Error(path + " needs splitting (" + lines + " lines)");
  if (lines >= 500) console.warn("Consider splitting", path, lines);
}

export function slowFiles(files) {
  return files
    .map(({ filepath, result, collectDuration = 0, setupDuration = 0 }) => ({
      file: filepath,
      setup: setupDuration,
      collection: collectDuration,
      execution: result?.duration ?? 0,
      ms: collectDuration + setupDuration + (result?.duration ?? 0),
    }))
    .sort((a, b) => b.ms - a.ms);
}

export default class TestTimes {
  onFinished(files = []) {
    const times = slowFiles(files);
    for (const { file, ms, setup, collection, execution } of times.slice(0, 10))
      console.log("Slowest:", Math.round(ms), "ms", file, { setup, collection, execution });
    for (const { file, ms } of times) {
      if (ms <= limit(file)) continue;
      console.error(file, "exceeded", limit(file), "ms. Reduce the work or reuse a saved fixture.");
      if (process.env.CI) process.exitCode = 1;
    }
  }
}

export function checkUnit(path, source) {
  if (integration(path)) return;
  if (
    /(?:from\s+|import\s*(?:\(\s*)?|require\s*\(\s*)["'](?:three(?:\/[^"']*)?|@dimforge\/rapier[^"']*|fake-indexeddb(?:\/[^"']*)?)["']/.test(
      source,
    )
  )
    throw new Error(path + " loads a real renderer, physics engine or database");
  if (
    /\bsimulate\s*\(|\bimport\s*\{[^}]*\bsimulate\b|\b(?:for|while)\s*\([^)]*\.phase\s*[!=]==?\s*["']final["']/.test(
      source,
    )
  )
    throw new Error(path + " runs a full match. Use small events or an integration test.");
}
