import { expect, it } from "vitest";
import { groupNames } from "./groupNames";

const sides = ["East", "West"];
const titles = ["North", "South", "North", "South"];
it("allows repeated division names across conferences and trims display spacing without changing the draft", () => {
  const draft = ["  Great   Lakes ", "South", "Great Lakes", "South"];
  const result = groupNames([" East", "West "], draft);
  expect(result.problem).toBeUndefined();
  expect(result.names).toEqual({
    conferences: sides,
    divisions: ["Great Lakes", "South", "Great Lakes", "South"],
  });
  expect(draft[0]).toBe("  Great   Lakes ");
});
it("reports the later duplicate in the right conference regardless of case or spacing", () => {
  expect(groupNames([" Great Lakes", "gREAT   Lakes "], titles).problem?.field).toBe(
    "Conference 2",
  );
  expect(groupNames(sides, ["North", "north ", "North", "South"]).problem?.field).toBe(
    "Division 2",
  );
  expect(groupNames(sides, ["North", "South", "Far West", " FAR   WEST"]).problem?.field).toBe(
    "Division 4",
  );
});
it("returns the first missing name in keyboard order", () => {
  expect(groupNames(["East", " "], ["  ", "South", "North", "South"]).problem?.field).toBe(
    "Division 1",
  );
});
