import { statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));

const MAPS = [
  "arm.webp",
  "arm-normal.webp",
  "cloth.webp",
  "cloth-normal.webp",
  "faces/sports-male-01.webp",
  "faces/sports-male-01-normal.webp",
  "faces/sports-male-02.webp",
  "faces/sports-male-02-normal.webp",
  "faces/sports-male-03.webp",
  "faces/sports-male-03-normal.webp",
  "faces/sports-male-04.webp",
  "faces/sports-male-04-normal.webp",
];

describe("body maps", () => {
  it("keeps the skin, cloth, and face photographs in the repo", () => {
    for (const name of MAPS) {
      expect(statSync(join(root, "assets/maps", name)).size).toBeGreaterThan(4000);
    }
  });
});
