import { describe, expect, it } from "vitest";
import { forBroadcast } from "./cut";
import { teamIntros } from "./intro";
import type { TapeEvent } from "../../engine/src/types";

const mark = (k: string, pid = 1): TapeEvent => ({ p: 1, pt: "REG", tr: "19:00", k, pid, side: "home" });

describe("team intros", () => {
  it("brings the visitors out first, then the home club", () => {
    const beats = teamIntros({
      awayCity: "Boise",
      awayName: "Boise Hounds",
      homeCity: "Dover",
      homeName: "Dover Gulls",
      away: [
        { last: "Berg", pos: "G" },
        { last: "Cho", pos: "D" },
        { last: "Lind", pos: "D" },
        { last: "Frost", pos: "C" },
      ],
      home: [{ last: "Holt", pos: "G" }, { last: "Rossi", pos: "L" }],
    });
    expect(beats.map((beat) => beat.side)).toEqual(["away", "home"]);
    expect(beats[0]?.line.startsWith("Visiting from Boise")).toBe(true);
    expect(beats[0]?.line).toContain("Berg");
    expect(beats[1]?.line.startsWith("And now, your Dover Gulls")).toBe(true);
  });
});

describe("forBroadcast", () => {
  it("drops the chatter and keeps the whistle faceoff", () => {
    const cut = forBroadcast([
      mark("period-start"),
      mark("faceoff"),
      mark("faceoff", 2),
      mark("hit", 3),
      mark("missed-shot"),
      mark("shot-on-goal"),
      mark("goal"),
    ]);
    expect(cut.map((event) => event.k)).toEqual(["period-start", "faceoff", "hit", "shot-on-goal", "goal"]);
  });
});
