import { GameThemeProvider } from "@blipit/sports-core/ui";
import { renderToStaticMarkup as render } from "react-dom/server";
const renderToStaticMarkup = (children: React.ReactNode) =>
  render(createElement(GameThemeProvider, { children }));
import { createElement } from "react";
import { describe, it, expect, vi } from "vitest";
import { meet, MeetSheet, commentator, medalStand, RelayHeader, RelayPanel } from "./relay";
import { findClips, type VoiceManifest } from "@blipit/sports-core/sound";
import { FrameGovernor } from "@blipit/sports-core/stage";
import StudioIntro from "@blipit/sports-core/studio";

const first = { runner: "Luz", elapsed: 41 };
const second = { runner: "Ben", elapsed: 83 };
const last = { runner: "Ruth", elapsed: 124 };

describe("relay meet consuming only public sports-core paths", () => {
  it.each([
    ["/", "Home"],
    ["/runners/rosa", "Runners"],
    ["/standings", "Standings"],
  ])("identifies the current navigation section for %s", (path, label) => {
    const header = renderToStaticMarkup(
      createElement(RelayHeader, { path, go: vi.fn(), settings: vi.fn() }),
    );
    expect(header).toContain('aria-label="Main"');
    expect(header).toContain('aria-label="Settings"');
    expect(header.match(/aria-current="page"/g)).toHaveLength(1);
    expect(header).toMatch(new RegExp('<a[^>]+aria-label="' + label + '"[^>]*aria-current="page"'));
  });
  it("does not highlight a section on a similar route", () => {
    const header = renderToStaticMarkup(
      createElement(RelayHeader, { path: "/runners-up", go: vi.fn(), settings: vi.fn() }),
    );
    expect(header).not.toContain("aria-current");
  });
  it("exposes the actual volume and requires a nonblank save name", () => {
    const sheet = (initial: string) =>
      renderToStaticMarkup(createElement(RelayPanel, { initial, save: vi.fn(), load: vi.fn() }));
    const blank = sheet("  ");
    expect(blank).toContain('aria-label="Mute Announcer"');
    expect(blank).toContain('aria-label="Announcer volume"');
    expect(blank).toContain('aria-valuetext="37%"');
    expect(blank).toMatch(/type="submit"[^>]*disabled/);
    expect(blank).toContain("Load saved game");
    expect(sheet("North meet")).not.toMatch(/type="submit"[^>]*disabled/);
  });
  it("renders the meet sheet with an accessible order, clock and crest", () => {
    const sheet = renderToStaticMarkup(createElement(MeetSheet, { times: [first, second] }));
    for (const token of [
      'aria-current="step"',
      "Grove",
      "<svg",
      "1. Luz",
      "1:23",
      "Display",
      'scope="col"',
    ])
      expect(sheet).toContain(token);
    // Intro is a browser component. Its import must be safe before mounting the app.
    expect(typeof StudioIntro).toBe("function");
  });
  it("records the finish without losing it when a later heat begins", () => {
    const race = meet(),
      other = meet();
    for (const split of [first, second, last]) {
      expect(race.record(split, split === last)).toBe(other.record({ ...split }));
    }
    race.record({ runner: "Zoë", elapsed: 40 });
    expect(race.tape.highlights).toEqual([[second, last]]);
    expect(race.tape.frames.map((s) => s.runner)).toEqual(["Ruth", "Zoë"]);
    expect(other.tape.highlights).toEqual([]);
  });
  it("delivers captions offline and allows a win to interrupt a handoff", async () => {
    vi.useFakeTimers();
    const seen: string[] = [];
    const announcer = await commentator((text) => seen.push(text));
    try {
      announcer.report(first);
      announcer.report(second);
      announcer.report(last, true);
      announcer.pause(true);
      await vi.advanceTimersByTimeAsync(5000);
      expect(seen.slice(-2)).toEqual(["Luz passes.", "Ruth wins!"]);
      announcer.pause(false);
      await vi.advanceTimersByTimeAsync(5000);
      expect(seen.at(-1)).toBe("");
    } finally {
      announcer.dispose();
      vi.useRealTimers();
    }
  });
  it("does not announce only part of a name if a clip is absent", () => {
    const manifest: VoiceManifest = {
      version: 1,
      banks: ["relay.mp3"],
      clips: { play_by_play: { ruth: [0, 0, 42], wins: [0, 42, 50] }, color: {}, pa: {} },
    };
    expect(findClips(manifest, "play_by_play", ["Ruth", "wins!"])).toEqual([
      [0, 0, 42],
      [0, 42, 50],
    ]);
    expect(findClips(manifest, "play_by_play", ["Luz", "wins!"])).toBeNull();
  });
  it("lights, binds and frees a runner's outfit in a headless Three scene", async () => {
    const stage = await medalStand();
    const disposed = vi.fn();
    stage.vest.geometry.addEventListener("dispose", disposed);
    expect(stage.vest.skeleton).toBe(stage.rig.skeleton);
    expect(stage.vest.geometry.getAttribute("skinWeight").getX(0)).toBe(1);
    expect(stage.scene.children.filter((n) => n.type.endsWith("Light")).length).toBeGreaterThan(0);
    stage.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
  });
  it("restores resolution when a cut has no measurable effect", () => {
    const changes: number[] = [];
    const quality = new FrameGovernor({ min: 1, max: 2 }, (r) => changes.push(r));
    for (let i = 0; i < 90; i++) quality.sample(0.06);
    expect(changes).toHaveLength(2);
    expect(changes[0]).toBeLessThan(2);
    expect(changes[1]).toBe(2);
  });
});
