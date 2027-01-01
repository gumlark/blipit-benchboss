import { it, expect } from "vitest";
import { makeTeam, lock } from "./roster";
import { crestFor } from "./crestFor";
it("matches every generated club and keeps the old manual ID through roster locks", () => {
  const marks = new Set<string>();
  for (const theme of ["Classic", "Sci-fi", "Whimsical"]) {
    for (let i = 0; i < 16; i++) {
      const team = makeTeam("winter0", i, theme);
      expect(team.crest, team.name).toBe(crestFor(team.name));
      marks.add(team.crest);
    }
  }
  expect(marks.size).toBe(48);
  const team = makeTeam("winter0", 9, "Whimsical");
  const saved = lock({ ...team, crest: "Bolt" });
  expect(lock(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
});
