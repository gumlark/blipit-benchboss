import { afterEach, expect, it, vi } from "vitest";
import {
  listLibraries,
  originalLibrary,
  registerLibrary,
  scopedKey,
  selectLibrary,
  selectedLibrary,
  selectionKey,
} from "./librarySelection";

const original = { name: originalLibrary, created: "" };
const first = "blipiticerestore" + "a".repeat(32);
const second = "blipiticerestore" + "b".repeat(32);
const older = "2026-12-25T16:00:00.000Z";
const newer = "2026-12-26T18:00:00.000Z";
const entry = (name: string) => "ice:library:restore:v1:" + name;

function memory() {
  const entries = new Map<string, string>();
  const storage = {
    get length() {
      return entries.size;
    },
    key: (i: number) => [...entries.keys()][i] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  };
  vi.stubGlobal("localStorage", storage);
  return { storage, entries };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("registers independent copies without activating, overwriting or changing settings", () => {
  const { entries } = memory();
  entries.set("ice:settings:v1", "existing preferences");
  expect(selectedLibrary()).toBe("blipiticev1");
  expect(listLibraries()).toEqual([original]);
  registerLibrary(first, older);
  registerLibrary(second, newer);
  registerLibrary(first, older);
  expect(() => registerLibrary(first, newer)).toThrow(/already in use/);
  expect(listLibraries()).toEqual([
    original,
    { name: second, created: newer },
    { name: first, created: older },
  ]);
  expect([...entries.keys()].sort()).toEqual(
    [entry(first), entry(second), "ice:settings:v1"].sort(),
  );
  expect(entries.get("ice:settings:v1")).toBe("existing preferences");
  expect(selectedLibrary()).toBe(originalLibrary);
  selectLibrary(second);
  expect(entries.get(selectionKey)).toBe(second);
  expect(selectedLibrary()).toBe(second);
  selectLibrary(originalLibrary);
  expect(selectedLibrary()).toBe(originalLibrary);
});

it("keeps the startup library and all its session keys fixed until reload", async () => {
  memory();
  registerLibrary(first, older);
  registerLibrary(second, newer);
  selectLibrary(first);
  vi.resetModules();
  const tab = await import("./librarySelection");
  selectLibrary(second);
  expect(tab.selectedLibrary()).toBe(second);
  expect(tab.tabLibrary).toBe(first);
  const keys = [
    "ice:current",
    "blipit-ice:draft:v1:club",
    "blipit-ice-league-setup-v1",
    "ice:schedule:season",
    "ice:report:season:1",
    "ice:leaders:period:season",
    "ice:leaders:sort:season",
  ];
  for (const key of keys) {
    expect(tab.scopedKey(key, originalLibrary)).toBe(key);
    expect(tab.scopedKey(key)).toBe(first + ":" + key);
    expect(tab.scopedKey(key, second)).toBe(second + ":" + key);
  }
  vi.resetModules();
  expect((await import("./librarySelection")).tabLibrary).toBe(second);
});

it("rejects missing or damaged registration even if it was listed before", () => {
  const { entries } = memory();
  expect(() => selectLibrary(first)).toThrow(/available/);
  registerLibrary(first, older);
  registerLibrary(second, newer);
  selectLibrary(first);
  expect(listLibraries()).toHaveLength(3);
  entries.delete(entry(second));
  expect(() => selectLibrary(second)).toThrow(/available/);
  expect(selectedLibrary()).toBe(first);
  entries.set(entry(first), "0");
  expect(selectedLibrary()).toBe(originalLibrary);
  expect(listLibraries()).toEqual([original]);
  expect(() => selectLibrary(first)).toThrow(/available/);
  expect(() => registerLibrary(first, newer)).toThrow(/already in use/);
  expect(() => registerLibrary(second, "bad date")).toThrow();
  expect(entries.get(entry(first))).toBe("0");
  selectLibrary(originalLibrary);
  expect(entries.get(selectionKey)).toBe(originalLibrary);
});

it("never opens a database outside the original and restored name formats", () => {
  const { entries } = memory();
  for (const name of [
    "",
    "other",
    first.toUpperCase(),
    first.slice(1),
    first.slice(0, -1),
    first + "0",
    first + ":extra",
  ]) {
    entries.set(selectionKey, name);
    entries.set(entry(name), older);
    expect(selectedLibrary()).toBe(originalLibrary);
    expect(() => selectLibrary(name)).toThrow();
    expect(() => registerLibrary(name, older)).toThrow();
    expect(() => scopedKey("ice:current", name)).toThrow();
  }
  expect(() => registerLibrary(originalLibrary, older)).toThrow();
  expect(listLibraries()).toEqual([original]);
});

it("uses the original when reads are blocked and propagates write failures", async () => {
  const { storage, entries } = memory();
  registerLibrary(first, older);
  const full = new DOMException("Quota", "QuotaExceededError");
  storage.setItem = () => {
    throw full;
  };
  expect(() => registerLibrary(second, newer)).toThrow(full);
  expect(() => selectLibrary(first)).toThrow(full);
  expect(() => selectLibrary(originalLibrary)).toThrow(full);
  expect(entries.has(selectionKey)).toBe(false);
  const blocked = new DOMException("Private", "SecurityError");
  storage.getItem = () => {
    throw blocked;
  };
  expect(listLibraries()).toEqual([original]);
  expect(selectedLibrary()).toBe(originalLibrary);
  vi.resetModules();
  expect((await import("./librarySelection")).tabLibrary).toBe(originalLibrary);
  expect(() => selectLibrary(first)).toThrow(blocked);
  expect(() => registerLibrary(second, newer)).toThrow(blocked);
});
