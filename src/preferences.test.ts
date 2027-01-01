import { afterEach, expect, it, vi } from "vitest";
import { qualities } from "@blipit/sports-core/quality";
import { defaults, readPrefs, writePrefs } from "./store";
function storage(stub: Pick<Storage, "getItem"> & Partial<Pick<Storage, "setItem">>) {
  vi.stubGlobal("localStorage", stub);
}
it("starts in 3D with captions and keeps explicit viewing preferences", () => {
  let raw: string | null = null;
  storage({
    getItem: () => raw,
    setItem: (_: string, value: string) => {
      raw = value;
    },
  });
  expect(readPrefs()).toMatchObject({ view: "3D", captions: true });
  raw = JSON.stringify({ speed: "Slow" });
  expect(readPrefs()).toMatchObject({ speed: "Slow", view: "3D", captions: true });
  for (const view of ["Classic", "3D", "Radio"] as const) {
    expect(writePrefs({ ...defaults, view, captions: false })).toBe(true);
    expect(readPrefs()).toMatchObject({ view, captions: false });
  }
});

it.each(["Matinee", "Evening", "Night"] as const)(
  "retains %s arena lighting through reload",
  (lighting) => {
    let raw = "";
    storage({
      getItem: () => raw,
      setItem: (_: string, value: string) => {
        raw = value;
      },
    });
    expect(writePrefs({ ...defaults, lighting })).toBe(true);
    expect(readPrefs().lighting).toBe(lighting);
  },
);
it.each(qualities)("persists the %s graphics tier without changing the view", (quality) => {
  let raw = "";
  storage({
    getItem: () => raw,
    setItem: (_: string, value: string) => {
      raw = value;
    },
  });
  expect(writePrefs({ ...defaults, view: "3D", quality })).toBe(true);
  expect(readPrefs()).toEqual({ ...defaults, view: "3D", quality });
});
afterEach(() => vi.unstubAllGlobals());

it("salvages valid options without trusting arbitrary preferences", () => {
  const raw = JSON.stringify({
    speed: "hyper",
    pace: "Brisk",
    view: "Radio",
    quality: "Unknown quality",
    lighting: "Outside",
    alerts: "yes",
    keys: 0,
    captions: true,
    aiRisk: 900,
    threshold: 0,
    disabled: ["Match lines", null, "unknown", "Match lines"],
    audio: { mode: "TV", voice: 0, pa: 2, crowd: 0.35, music: "loud", pack: false },
    extra: true,
  });
  const write = vi.fn<Storage["setItem"]>();
  storage({ getItem: () => raw, setItem: write });
  const p = readPrefs();
  expect(p).toEqual({
    ...defaults,
    pace: "Brisk",
    view: "Radio",
    captions: true,
    threshold: 0,
    disabled: ["Match lines"],
    audio: { ...defaults.audio, voice: 0, crowd: 0.35, pack: false },
  });
  expect(write).not.toHaveBeenCalled();
  expect(writePrefs({ ...p, speed: "broken" })).toBe(true);
  expect(write).toHaveBeenCalledWith("ice:settings:v1", expect.any(String));
  expect(JSON.parse(write.mock.calls[0][1])).toEqual(p);
});
it.each([
  "",
  "[]",
  "null",
  "{",
  '{"audio":null,"disabled":null}',
  '{"audio":[],"disabled":"Power play"}',
])("recovers from malformed preference payload %s", (raw) => {
  storage({ getItem: () => raw });
  const p = readPrefs();
  expect(p).toEqual(defaults);
  p.audio.voice = 0;
  p.disabled.push("Timeout");
  expect(readPrefs().audio.voice).toBeGreaterThan(0);
  expect(readPrefs().disabled).toHaveLength(0);
});
it("exposes denied writes to the caller while blocked reads use defaults", () => {
  const blocked = () => {
    throw Error("Denied");
  };
  storage({ getItem: blocked, setItem: blocked });
  expect(readPrefs()).toEqual(defaults);
  expect(writePrefs(defaults)).toBe(false);
});
