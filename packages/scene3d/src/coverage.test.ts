import { expect, it } from "vitest";
import type { Frame } from "@blipit/engine";
import { cameraEnd, resetShot, coverage, replayAngle } from "./coverage";
it("locks reverse cameras across center and cuts on line-up before the puck drops", () => {
  expect(cameraEnd(-1, 9)).toBe(-1);
  expect(cameraEnd(-1, 26)).toBe(1);
  expect(cameraEnd(-1, 9, true)).toBe(1);
  const whistle: Frame = { ...shot(5, ""), phase: "faceoff", wait: 5 };
  const lineup = { ...whistle, tick: 6, wait: 4 };
  expect(resetShot(whistle, lineup)).toBe(true);
  expect(resetShot(lineup, { ...lineup, tick: 7, wait: 3 })).toBe(false);
});
const fresh: Frame = {
  period: 1,
  tick: 0,
  clock: 1200,
  score: [0, 0],
  players: [],
  event: "",
  puck: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1 },
};
const shot = (tick: number, event: string, x = 78): Frame => ({
  ...fresh,
  phase: "play",
  tick,
  event,
  puck: { ...fresh.puck, x },
});
it("holds a selected view through goals and whistles and honors reduced motion", () => {
  const paused: Frame = {
    ...shot(36, "goal"),
    phase: "faceoff",
    wait: 19,
    signal: "Goal · center ice",
  };
  const live = (f: Frame) => coverage(f, "Director", false, undefined, 68);
  expect(live(paused)).toBe("Goal line");
  expect(live({ ...paused, signal: "Covered by Xu" })).toBe("Crease");
  expect(live({ ...paused, wait: 4 })).toBe("Draw");
  expect(live({ ...paused, phase: "intermission" })).toBe("Wide");
  for (const station of ["Seat · center", "Free", "Referee", "Home goalie", "Crease"]) {
    expect(coverage(paused, station, false, "Rinkside", 2)).toBe(station);
  }
  expect(coverage(paused, "Director", true, "Rinkside", 2)).toBe("Wide");
  expect(coverage(shot(25, ""), "Director", false, undefined, 3)).toBe("Draw");
  expect(coverage(shot(25, ""), "Director", false, undefined, 9)).toBe("Director");
});
it("composes repeatable reverse angles and never previews a goal from a different highlight", () => {
  const tape = [
    shot(1, "pass"),
    shot(47, "shot"),
    shot(48, "goal"),
    shot(49, ""),
    shot(50, "faceoff", 0),
  ];
  expect(tape.map((_, i) => replayAngle(tape, i))).toEqual([
    "Rinkside",
    "Goal line",
    "Goal line",
    "Goal line",
    "Rinkside",
  ]);
  expect(replayAngle([shot(21, "shot"), shot(22, "goal", -80)], 0)).toBe("Rinkside");
  expect(replayAngle([shot(21, "shot"), { ...shot(22, "goal"), period: 2 }], 0)).toBe("Rinkside");
  expect(replayAngle(tape, 1)).toBe("Goal line");
});

it("keeps TV cuts stable at possession and period boundaries", () => {
  const view = (p: Partial<Frame>, age = 8) =>
    coverage({ ...fresh, ...p }, "Director", false, undefined, age);
  for (const [period, bench] of [
    [1, "Away bench"],
    [2, "Home bench"],
  ] as const) {
    for (const wait of [7, 8, 27, 28])
      expect(view({ phase: "intermission", signal: "Intermission", period, wait })).toBe(
        wait === 8 || wait === 27 ? bench : "Wide",
      );
  }
  expect(view({ phase: "final" })).toBe("Wide");
  expect(view({ phase: "faceoff", wait: 9, signal: "Opening draw" })).toBe("Draw");
  expect(view({ phase: "faceoff", wait: 9, infraction: 0 })).toBe("Penalty call");
  expect(view({ phase: "faceoff", wait: 9 })).toBe("Director");
  expect(view({ phase: "play" }, 6)).toBe("Draw");
  expect(view({ phase: "play" }, 7)).toBe("Director");
  expect(view({ phase: "play" }, -1)).toBe("Director");
});
it("holds approach shots and refuses to cross a splice or a backward seek", () => {
  const frame = shot(3, "");
  const approach = {
    kind: "penaltyShot",
    shooter: 0,
    goalie: 38,
    round: 1,
    started: 3,
    stage: "setup",
  } as const;
  expect(replayAngle([], 0)).toBe("Director");
  expect(replayAngle([{ ...frame, approach }], 0)).toBe("High slot");
  expect(replayAngle([{ ...frame, phase: "faceoff", wait: 3 }], 0)).toBe("Draw");
  expect(cameraEnd(1, 90, false, -88)).toBe(-1);
  expect(cameraEnd(0, 0)).toBe(1);
  expect(resetShot(frame, { ...frame, approach })).toBe(true);
  for (const next of [shot(2, "goal"), shot(12, "goal"), shot(7, "goal")]) {
    expect(replayAngle([frame, next], 0)).toBe("Rinkside");
    expect(replayAngle([shot(3, "goal"), { ...next, event: "" }], 1)).toBe("Rinkside");
  }
});
