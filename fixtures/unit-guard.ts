// Adapted from gumlark/blipit-legends src/test/no3D.ts (GPL-3.0-only).
import { afterAll, expect, vi } from "vitest";

const file = expect.getState().testPath;
if (!file) throw new Error("Cannot determine test isolation boundary");
if (!/\.integration\.test\.tsx?$/.test(file)) {
  const loaded = new Set<string>();
  function reject(name: string): never {
    loaded.add(name);
    throw new Error(`${file} loaded ${name}. Mock the importing boundary. See docs/testing.md.`);
  }
  vi.doMock("three", () => reject("Three.js"));
  vi.doMock("@dimforge/rapier3d-compat", () => reject("Rapier"));
  // Catch dependencies bundled into a module and imports swallowed by lazy loaders.
  Object.defineProperty(globalThis, "__THREE__", {
    configurable: true,
    set() {
      reject("Three.js");
    },
  });
  afterAll(() => {
    Reflect.deleteProperty(globalThis, "__THREE__");
    expect([...loaded], "A unit test loaded a real 3D dependency").toEqual([]);
  });
}
