import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { preProcessFile, sys } from "typescript";
import { expect, it } from "vitest";
import { allowed } from "./core-imports";
const root = fileURLToPath(new URL("../packages/sports-core/", import.meta.url));
it("keeps production imports inside sports-core or its declared React, Three and BlipIt dependencies", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  const files = sys.readDirectory(resolve(root, "src"), [".ts", ".tsx"], ["**/*.test.*"]);
  expect(files.length).toBeGreaterThan(0);
  const outside: string[] = [];
  for (const path of files) {
    const source = readFileSync(path, "utf8");
    for (const { fileName: name } of preProcessFile(source, true, true).importedFiles) {
      if (!allowed(root, path, name, pkg.dependencies)) outside.push(path + " imports " + name);
    }
  }
  expect(outside).toEqual([]);
});
