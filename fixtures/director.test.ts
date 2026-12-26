import { describe, expect, it, vi } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import {
  CameraDirector,
  selectCamera,
  lensForHeight,
  type DirectorAdapter,
  type Vec3,
} from "@blipit/sports-core/stage";

// Relay racing supplies a timing gate, fixed finish view and a changing lead runner.
// No engine, hockey coordinates, roster or scene package enters this fixture.
type Split = { metres: number; leader: string };
const lane = new Map<string, Vec3>([
  ["A", [10, 1.8, 0]],
  ["B", [12, 1.7, 2]],
]);
const relay: DirectorAdapter<Split, string, Vec3> = {
  automatic: "World feed",
  fixed: new Set(["Finish"]),
  seats: new Set(["North", "South"]),
  seatLabel: "View from the stands",
  outside: new Set(["Orbit", "Finish"]),
  free: {
    name: "Orbit",
    home: { position: [0, 14, 27], target: [0, 0, 0], radius: 100, floor: 2, fov: 48 },
  },
  subjects: new Map<string, string | ((f: Split) => string)>([
    ["Blue lane", "B"],
    ["First", (f) => f.leader],
  ]),
  emphasis: (f) => f.metres / 100,
  shot(name, f, _aspect, tight) {
    const x = name === "Finish" ? 100 : f.metres;
    return {
      eye: [x, 8, name === "North" ? -16 : 16],
      target: [x, 1, 0],
      fov: 50 - 10 * tight,
      tracking: { point: [f.metres, 1, 0], margin: [4, 1, 4] },
    };
  },
  follow: (f, _id, eye) => ({ eye, target: [f.metres, 1, 0], fov: 72, near: 0.12 }),
  insert: (f) => (f.metres === 100 ? { eye: [101, 2, 0], target: [99, 1, 0], fov: 23 } : undefined),
};
const before = { metres: 24, leader: "A" },
  finish = { metres: 100, leader: "B" };
function rig() {
  const attributes = new Map([
    ["role", "img"],
    ["aria-label", "Relay"],
  ]);
  const canvas = Object.assign(new EventTarget(), {
    tabIndex: -1,
    style: { touchAction: "pan-y" },
    clientWidth: 800,
    clientHeight: 450,
    ownerDocument: new EventTarget(),
    getAttribute: (k: string) => attributes.get(k) ?? null,
    setAttribute: (k: string, v: string) => attributes.set(k, v),
    removeAttribute: (k: string) => attributes.delete(k),
  }) as unknown as HTMLCanvasElement;
  const camera = new PerspectiveCamera(50, 16 / 9, 1, 900);
  const invalidate = vi.fn();
  const director = new CameraDirector(camera, canvas, relay, invalidate);
  const show = (station: string, frame: Split = before, seek = false) =>
    director.show(station, frame, lane, seek, 0.05);
  const key = (value: string) =>
    canvas.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: value }));
  return { canvas, camera, director, show, key, invalidate };
}

describe("shared director for a relay broadcast", () => {
  it("selects automatic cutaways without taking over a spectator, runner or manual camera", () => {
    const select = (station: string, frame = finish) =>
      selectCamera(relay, station, frame, lane, 16 / 9, 0.5);
    expect(select("World feed").kind).toBe("insert");
    expect(select("World feed", before).kind).toBe("automatic");
    expect(select("retired camera", before).kind).toBe("automatic");
    expect(select("Finish").kind).toBe("fixed");
    expect(select("Orbit").kind).toBe("free");
    expect(select("North").kind).toBe("seat");
    expect(select("Blue lane")).toMatchObject({ kind: "subject", id: "B" });
    expect(select("First", before)).toMatchObject({ kind: "subject", id: "A" });
    expect(select("First")).toMatchObject({ kind: "subject", id: "B" });
    expect(select("First", { ...before, leader: "unavailable" }).kind).toBe("automatic");
  });
  it("cuts on a seek, tracks transitions and keeps an automatic insert out of the next shot", () => {
    const { show, camera, director } = rig();
    show("World feed");
    expect(camera.position.x).toBe(24);
    show("World feed", { ...before, metres: 80 });
    expect(camera.position.x).toBeGreaterThan(24);
    expect(camera.position.x).toBeLessThan(80);
    const forward = camera.getWorldDirection(new Vector3());
    const focus = camera.position.clone().addScaledVector(forward, -camera.position.z / forward.z);
    expect(focus.x).toBeCloseTo(76);
    show("World feed", { ...before, metres: 3 }, true);
    expect(camera.position.x).toBe(3);
    show("World feed", finish);
    expect(camera.position.x).toBe(101);
    expect(camera.fov).toBe(23);
    show("World feed");
    expect(camera.position.x).toBe(24);
    show("Finish");
    expect(camera.position.x).toBe(100);
    expect(camera.layers.isEnabled(1)).toBe(false);
    expect(show("First")).toBe("A");
    expect(camera.near).toBe(0.12);
    expect(show("First", finish)).toBe("B");
    expect(camera.position.toArray()).toEqual(lane.get("B"));
    expect(camera.layers.isEnabled(1)).toBe(true);
    director.dispose();
  });
  it("restores the viewer's canvas attributes and releases seat controls on station changes", () => {
    const { show, camera, director, canvas, key, invalidate } = rig();
    show("North");
    expect(canvas.tabIndex).toBe(0);
    expect(canvas.style.touchAction).toBe("none");
    expect(canvas.getAttribute("aria-label")).toBe("View from the stands");
    const original = camera.fov;
    key("+");
    show("North");
    expect(camera.fov).toBeCloseTo(original / 1.25);
    key("ArrowLeft");
    show("North");
    const turned = camera.quaternion.clone();
    key("Home");
    show("North");
    expect(camera.fov).toBeCloseTo(original);
    expect(camera.quaternion.equals(turned)).toBe(false);
    for (const modifier of ["ctrlKey", "metaKey"]) {
      const pageZoom = Object.assign(new Event("wheel", { cancelable: true }), {
        deltaY: -100,
        [modifier]: true,
      });
      canvas.dispatchEvent(pageZoom);
      expect(pageZoom.defaultPrevented).toBe(false);
      show("North");
      expect(camera.fov).toBeCloseTo(original);
    }
    canvas.dispatchEvent(Object.assign(new Event("wheel", { cancelable: true }), { deltaY: -100 }));
    show("North");
    expect(camera.fov).toBeLessThan(original);
    canvas.dispatchEvent(new Event("dblclick"));
    show("North");
    expect(camera.fov).toBeCloseTo(original);
    show("Finish");
    expect(canvas.tabIndex).toBe(-1);
    expect(canvas.style.touchAction).toBe("pan-y");
    expect(canvas.getAttribute("aria-label")).toBe("Relay");
    invalidate.mockClear();
    key("+");
    canvas.dispatchEvent(new Event("dblclick"));
    expect(invalidate).not.toHaveBeenCalled();
    director.dispose();
  });
  it("preserves new host labels and enables keyboard zoom on a free camera", () => {
    const { show, canvas, key, camera, director } = rig();
    show("North");
    canvas.setAttribute("aria-label", "Relay · Orbit");
    show("Orbit");
    expect(canvas.getAttribute("aria-label")).toBe("Relay · Orbit");
    expect(canvas.getAttribute("aria-description")).toContain("Arrow keys");
    const radius = camera.position.length();
    key("=");
    expect(camera.position.length()).toBeCloseTo(radius * 0.8);
    key("-");
    expect(camera.position.length()).toBeCloseTo(radius);
    key("+");
    key("Home");
    expect(camera.position.length()).toBeCloseTo(radius);
    show("South");
    expect(canvas.getAttribute("aria-description")).toBeNull();
    canvas.setAttribute("aria-label", "Relay · Finish");
    show("Finish");
    expect(canvas.getAttribute("aria-label")).toBe("Relay · Finish");
    expect(canvas.tabIndex).toBe(-1);
    director.dispose();
  });
  it("releases orbit input and keeps independent views isolated", () => {
    const a = rig(),
      b = rig();
    a.show("Orbit");
    expect(a.camera.position.y).toBeCloseTo(14);
    expect(a.camera.layers.isEnabled(1)).toBe(false);
    b.show("North");
    b.key("+");
    b.show("North");
    a.key("Home");
    a.show("Orbit");
    expect(a.camera.fov).toBe(48);
    expect(b.camera.fov).toBeLessThan(48);
    a.director.dispose();
    expect(a.canvas.tabIndex).toBe(-1);
    expect(a.canvas.style.touchAction).toBe("pan-y");
    b.director.dispose();
    expect(lensForHeight(20, 10)).toBeCloseTo(90);
  });
});
