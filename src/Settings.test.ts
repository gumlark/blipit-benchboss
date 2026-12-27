import { afterEach, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { Settings, watchPictureSize } from "./Settings";
import { defaults } from "./store";

// The download control subscribes to browser-only cache state.
vi.mock("./Downloads", () => ({ Downloads: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(["Classic", "3D", "Radio"] as const)("shows the available shortcuts in %s", (view) => {
  const render = (keys: boolean) =>
    renderToStaticMarkup(
      createElement(GameThemeProvider, {
        children: createElement(Settings, { prefs: { ...defaults, view, keys }, update: vi.fn() }),
      }),
    );
  const help = render(true);
  for (const key of ["K", "N", "R", "Esc", "F"]) expect(help).toContain("<kbd>" + key + "</kbd>");
  expect(help.includes("<kbd>C</kbd>")).toBe(view === "3D");
  expect(help.includes("Skip intro")).toBe(view !== "Classic");
  expect(render(false)).not.toContain("Shortcut keys");
});

function picture(withArena: boolean, initial?: { width: number; height: number }) {
  let canvas = initial ?? null;
  const arena = withArena ? { querySelector: () => canvas } : null;
  const targets = new Map<object, MutationObserverInit>();
  let measure: () => void;
  vi.stubGlobal("document", {
    querySelector: (selector: string) => (selector === ".arena" ? arena : canvas),
  });
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe(target: object, options: MutationObserverInit) {
        targets.set(target, options);
      }
      disconnect() {
        targets.clear();
      }
    },
  );
  const report = vi.fn();
  const stop = watchPictureSize(report);
  return {
    arena,
    targets,
    report,
    stop,
    update(next: typeof canvas) {
      canvas = next;
      measure();
    },
  };
}

it("observes a lazy renderer, resolution changes and replacement, without observing menus", () => {
  const { arena, targets, report, update, stop } = picture(true);
  expect([...targets]).toEqual([[arena, { childList: true }]]);
  const first = { width: 400, height: 240 };
  update(first);
  expect(report).toHaveBeenLastCalledWith("400 × 240");
  expect(targets.get(first)).toEqual({ attributes: true, attributeFilter: ["width", "height"] });
  first.width = 420;
  update(first);
  expect(report).toHaveBeenLastCalledWith("420 × 240");
  update({ width: 1920, height: 1080 });
  expect(targets.has(first)).toBe(false);
  expect(report).toHaveBeenLastCalledWith("1920 × 1080");
  update(null);
  expect(report).toHaveBeenLastCalledWith("");
  stop?.();
  expect(targets.size).toBe(0);
});

it("uses an existing picture only when available outside an arena", () => {
  expect(picture(false).stop).toBeUndefined();
  const existing = { width: 960, height: 540 };
  const { targets, report, stop } = picture(false, existing);
  expect([...targets.keys()]).toEqual([existing]);
  expect(report).toHaveBeenCalledWith("960 × 540");
  stop?.();
  expect(targets.size).toBe(0);
});
