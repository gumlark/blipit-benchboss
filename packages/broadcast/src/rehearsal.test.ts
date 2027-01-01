import { expect, it } from "vitest";
import { rehearsal } from "./rehearsal";

it("keeps the two announcers on their recorded hockey lines when the lexicon changes", () => {
  expect(rehearsal.map(({ speaker, text }) => [speaker, text])).toEqual([
    ["play_by_play", expect.stringContaining("Jim, the ice is clean")],
    ["color", expect.stringContaining("A clean draw buys a lot of space.")],
    ["play_by_play", "Makes the save!"],
    ["play_by_play", "What a goal!"],
    ["color", "When a goal goes in, the whole building feels different."],
  ]);
});
