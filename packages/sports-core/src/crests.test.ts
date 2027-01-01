import { crests, trims } from "./crestIds";
import { expect, it } from "vitest";
import { crestLayers, crestPath } from "./crests";
const names = ["Peaks", "Bolt", "Star", "Wing", "Crown", "Wave", "Moon", "Pine"];
it("keeps the eight silhouettes and falls back safely for unknown saves", () => {
  expect(new Set(names.map(crestPath)).size).toBe(8);
  for (const key of ["", "constructor", "__proto__"])
    expect(crestPath(key)).toBe(crestPath("Peaks"));
});
it.each(names)("simplifies %s at scoreboard scale", (name) => {
  const draw = (small: boolean) => crestLayers(name, "#123456", "#ffcc00", small);
  expect(draw(true).length).toBeLessThan(draw(false).length);
  expect(draw(true)[0].width).toBeGreaterThan(draw(false)[0].width);
  expect(draw(false).map((l) => l.color)).toEqual([
    "#f7faff",
    "#061628",
    "#123456",
    "#ffcc00",
    "#f7faff",
    "#f7faff",
  ]);
  expect(draw(false)).toEqual(draw(false));
});
it.each([
  ["#ffffff", "#eeeeee", "#061628"],
  ["#010101", "#111111", "#f7faff"],
])("separates similar colors on %s", (base, trim, face) => {
  const layers = crestLayers("Peaks", base, trim, false);
  expect(layers[3].color).toBe(face);
  expect(layers[4].color).toBe(face);
});
it("draws unique shapes and combinations independent of palette", () => {
  const drawings = new Set<string>();
  for (const id of crests) {
    for (const style of ["", ...Object.keys(trims)]) {
      const key = style ? id + "/" + style : id;
      const layers = crestLayers(key, "#333333", "#777777");
      drawings.add(JSON.stringify(layers));
      expect(crestPath(key)).toBe(crestPath(id));
    }
  }
  expect(drawings.size).toBe(624);
});
