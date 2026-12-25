import { describe, expect, it } from "vitest";
import { callLine, clipIds, slug } from "./call";
import type { TapeEvent } from "../../engine/src/types";

const book = {
  player: (id?: number) =>
    id === 1 ? { first: "Connor", last: "McDavid" } : id === 2 ? { first: "Leon", last: "Draisaitl" } : undefined,
  team: () => "Oilers",
  abbrev: () => "EDM",
};

describe("call", () => {
  it("names the scorer and the helper", () => {
    const event: TapeEvent = {
      p: 2,
      pt: "REG",
      tr: "8:12",
      k: "goal",
      side: "home",
      pid: 1,
      a1: 2,
      pen: "power-play",
    };
    expect(callLine(event, book)).toBe("Goal, Oilers. McDavid, from Draisaitl. Power play.");
    expect(clipIds(event, book)).toEqual([
      "pbp/goal",
      "teams/EDM",
      "names/mcdavid",
      "pbp/from",
      "names/draisaitl",
      "pbp/power-play",
    ]);
    expect(slug("St. Louis")).toBe("stlouis");
  });
});
