import { describe, expect, it } from "vitest";
import { DRESSED_DEFENSE, DRESSED_FORWARDS, DRESSED_GOALIES, dress } from "./roster";
import type { RosterPlayer } from "./roster";
import { applyFinal, sortStandings } from "./standings";
import type { Standing } from "./standings";

const player = (id: number, pos: string, g: number): RosterPlayer => ({
  id,
  first: "A",
  last: `P${id}`,
  team: "EDM",
  pos,
  g,
  a: 10,
  gp: 30,
  toi: 900,
  pim: 8,
  sog: 40,
  fo: pos === "C" ? 0.5 : 0,
});

describe("dress", () => {
  it("dresses 12 forwards, 6 defensemen and 2 goalies, and scratches the rest", () => {
    const players = [
      ...Array.from({ length: 16 }, (_, i) => player(i + 1, i % 3 === 0 ? "C" : i % 3 === 1 ? "L" : "R", 20 - i)),
      ...Array.from({ length: 8 }, (_, i) => player(100 + i, "D", 8 - i)),
      ...Array.from({ length: 3 }, (_, i) => player(200 + i, "G", 0)),
    ];
    const night = dress(players);
    expect(night.forwards).toHaveLength(DRESSED_FORWARDS);
    expect(night.defense).toHaveLength(DRESSED_DEFENSE);
    expect(night.goalies).toHaveLength(DRESSED_GOALIES);
    expect(night.scratches).toHaveLength(16 + 8 + 3 - 20);
    expect(night.counts).toEqual({ F: 16, D: 8, G: 3 });
    expect(night.lines.length).toBeGreaterThan(0);
    expect(night.forwards[0]?.g).toBeGreaterThan(night.forwards[11]?.g ?? 0);
  });
});

describe("standings", () => {
  it("gives two points for a win and one for an overtime loss", () => {
    const base: Standing = {
      abbrev: "EDM",
      division: "Pacific",
      conference: "Western",
      gp: 0,
      w: 0,
      l: 0,
      otl: 0,
      pts: 0,
      rw: 0,
      gf: 0,
      ga: 0,
    };
    const win = applyFinal(base, 4, 2, "REG", true);
    const otl = applyFinal(win, 3, 3, "OT", false);
    expect(otl.pts).toBe(3);
    expect(otl.otl).toBe(1);
    expect(otl.gf).toBe(7);
    expect(sortStandings([otl, { ...base, abbrev: "VAN", pts: 4 }])[0]?.abbrev).toBe("VAN");
  });
});
