import { expect, it, vi } from "vitest";
import { frame, info, type Game, type Frame } from "@blipit/engine";
import { pregameCues } from "./pregame";
import { calls, publicAddress, surname } from "./lexicon";

vi.mock(
  "@blipit/engine",
  () =>
    ({
      frame: vi.fn<typeof frame>(),
      info: vi.fn<typeof info>(),
    }) satisfies Pick<typeof import("@blipit/engine"), "frame" | "info">,
);

const game = {
  teams: [{ name: "Fir Shoals" }, { name: "Snow" }] as Game["teams"],
  period: 1,
  phase: "faceoff",
  tick: 0,
  seed: "winter0",
} as Game;

it("separates the PA greeting, short card and handoff without reading a lineup", () => {
  expect(pregameCues(game, "welcome")[0].parts).toEqual(publicAddress.start);
  expect(pregameCues(game, "welcome", false, true).map((c) => c.parts)).toEqual([
    ["Fir Shoals.", "Snow."],
  ]);
  expect(pregameCues(game, "handoff")[0].speaker).toBe("color");
  expect(pregameCues(game, "handoff", false, true)).toEqual([]);
  expect(pregameCues(game, "cancel")).toEqual([]);
  expect(pregameCues({ ...game, tick: 1 }, "welcome")).toEqual([]);
  expect(pregameCues({ ...game, period: 2 }, "welcome")).toEqual([]);
  expect(pregameCues({ ...game, phase: "play" }, "welcome")).toEqual([]);
  expect(frame).not.toHaveBeenCalled();
});
it("keeps custom skaters and omits a pulled goalie from the starting unit", () => {
  const positions = ["C", "LW", "RW", "D", "D", "G"] as const;
  const players = positions.map((position, i) => ({ position, name: "Rin Skater" + i }));
  vi.mocked(frame).mockReturnValue({ players: players.map((_, i) => ({ i, side: 0 })) } as Frame);
  vi.mocked(info).mockImplementation((_, i) => players[i] as ReturnType<typeof info>);
  const names = players.map((p) => surname(p.name));
  expect(pregameCues(game, "goalies")[0].parts).toEqual([
    calls.away[1],
    names[5],
    calls.home[0],
    calls.pull[1],
  ]);
  expect(pregameCues(game, "home")).toEqual([]);
  expect(pregameCues(game, "away")[0].parts).toEqual([
    "Fir Shoals.",
    calls.middle[0],
    names[0],
    calls.left[0],
    names[1],
    calls.right[0],
    names[2],
    calls.defense[1],
    names[3],
    names[4],
  ]);
  expect(pregameCues(game, "away", true)[0].parts).toEqual([
    calls.change[1],
    "Fir Shoals.",
    ...names.slice(0, 5),
  ]);
  expect(pregameCues(game, "away", false, true)[0].parts).toEqual([
    "Fir Shoals.",
    ...names.slice(0, 5),
  ]);
});
