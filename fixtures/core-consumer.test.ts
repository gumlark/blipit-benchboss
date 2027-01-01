import { resolve } from "node:path";
import { it, expect } from "vitest";
import { allowed } from "./core-imports";
const root = resolve("core");
const path = resolve(root, "src", "ui", "Header.tsx");
it("requires an exact allowlisted and declared package, including subpaths", () => {
  const dependencies = { react: "*", "@gumlark/blipit-voices": "*", "@blipit/engine": "*" };
  for (const name of ["react", "react/jsx-runtime", "@gumlark/blipit-voices"])
    expect(allowed(root, path, name, dependencies)).toBe(true);
  for (const name of ["reactive", "three", "@blipit/engine", "@gumlark/blipit-voices-extra"])
    expect(allowed(root, path, name, dependencies)).toBe(false);
});
it("keeps relative imports inside the actual source directory", () => {
  expect(allowed(root, path, "../theme", {})).toBe(true);
  expect(allowed(root, path, "../../src-other/theme", {})).toBe(false);
});
