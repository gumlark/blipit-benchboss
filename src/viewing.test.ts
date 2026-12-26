import { afterEach, expect, it, vi } from "vitest";
import { cameraChoices, seatName } from "@blipit/scene3d/cameras";
import { makeLeague } from "@blipit/league";
import { defaults, readPrefs, writePrefs, type Prefs } from "./store";
import {
  readViewing,
  replayView,
  remembered,
  restoreCamera,
  switchCamera,
  switchView,
} from "./viewing";

const teams = makeLeague();
const cameras = cameraChoices(teams.slice(0, 2));
const skater = cameras.find((name) => name.includes(" #"))!;
const seat = seatName({ section: "C", row: 9, place: 8 });
const view = (p: Prefs, v: Prefs["view"]) => ({ ...p, ...switchView(p, v) });
const camera = (p: Prefs, c: string) => ({ ...p, ...switchCamera(p, c) });
const mode = (p: Prefs, mode: Prefs["audio"]["mode"]) => ({ ...p, audio: { ...p.audio, mode } });
afterEach(() => vi.unstubAllGlobals());

it("remembers independent announcer choices, including silence, without touching the mixer", () => {
  const initial = { ...defaults, audio: { ...defaults.audio, crowd: 0.23, voice: 0 } };
  let p = view(initial, "3D");
  expect(p.audio).toEqual(initial.audio);
  p = camera(p, seat);
  expect(p.audio.mode).toBe("Off");
  p = camera(mode(p, "Radio"), "Seat · corner");
  expect(p.audio.mode).toBe("Radio");
  p = camera(p, skater);
  expect(p.audio.mode).toBe("Off");
  p = view(mode(p, "TV"), "Radio");
  expect(p.audio.mode).toBe("Radio");
  p = view(mode(p, "Off"), "3D");
  expect(p.audio).toEqual(initial.audio);
  expect(restoreCamera(p, cameras)).toBe(skater);
  p = camera(p, remembered(p, "seat", cameras));
  expect(p.audio.mode).toBe("Radio");
  expect(restoreCamera(p, cameras)).toBe("Seat · corner");
  p = view(p, "Classic");
  expect(p.audio).toEqual(initial.audio);
  p = view(p, "Radio");
  expect(p.audio.mode).toBe("Off");
  expect(initial.viewing).toEqual(readViewing(undefined));
});

it("restores a specific seat outside the quick list and validates the player against both lineups", () => {
  const p = camera(camera(camera(view(defaults, "3D"), "Wide"), skater), seat);
  expect(cameras).not.toContain(seat);
  expect(restoreCamera(p, cameras)).toBe(seat);
  expect(remembered(p, "eyes", cameras)).toBe(skater);
  expect(remembered(p, "tv", cameras)).toBe("Wide");
  const different = cameraChoices(teams.slice(2, 4));
  expect(remembered(p, "eyes", different)).toBe("Home goalie");
  const official = camera(p, "Referee");
  expect(restoreCamera(official, different)).toBe("Referee");
  expect(switchCamera(official, "Bogus")).toEqual({});
});

it("round-trips new settings, repairs malformed values independently, and accepts older preferences", () => {
  let raw = JSON.stringify({ view: "Radio", audio: { mode: "Off" } });
  vi.stubGlobal("localStorage", {
    getItem: () => raw,
    setItem: (_: string, data: string) => {
      raw = data;
    },
  });
  const old = readPrefs();
  expect(old.viewing).toEqual(defaults.viewing);
  expect(old.audio.mode).toBe("Off");
  const p = camera(camera(view(old, "3D"), seat), skater);
  expect(writePrefs(p)).toBe(true);
  expect(readPrefs()).toEqual(p);
  raw = JSON.stringify({
    ...p,
    viewing: {
      picture: "tv",
      tv: "Seat · center",
      seat: "Seat A · center · row 99",
      eyes: "not a real player",
      announcers: { tv: "Bad", radio: "TV", eyes: ["Off"], seat: "Off", other: "Radio" },
    },
  });
  expect(readPrefs().viewing).toEqual({
    ...defaults.viewing,
    announcers: { radio: "TV", seat: "Off" },
  });
  for (const value of [null, [], true, { picture: "__proto__", announcers: null }])
    expect(readViewing(value)).toEqual(defaults.viewing);
});

it("opens seat and participant replays on the broadcast without changing the chosen live station", () => {
  for (const station of [seat, "Seat · center", skater, "Home goalie", "Away goalie", "Referee"]) {
    const selected = camera(view(defaults, "3D"), station);
    expect(replayView(station)).toBe("Director");
    expect(restoreCamera(selected, cameras)).toBe(station);
  }
  for (const fixed of ["Director", "Wide", "Rinkside", "Goal line", "Overhead"])
    expect(replayView(fixed)).toBe(fixed);
});
