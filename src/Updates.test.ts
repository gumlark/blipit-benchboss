import { afterEach, expect, it, vi } from "vitest";
import { activate, releaseInfo, releaseNotes, RecoveryBoundary, refreshShell } from "./Updates";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("requires a complete release identity and never invents a version", () => {
  const version = "0.4.0",
    sha = "a".repeat(40);
  for (const value of [
    null,
    { version },
    { sha },
    { version: "latest", sha },
    { version, sha: "1234567" },
  ])
    expect(releaseInfo(value)).toBeNull();
  expect(releaseInfo({ version, sha })).toEqual({ version, sha });
  expect(
    RecoveryBoundary.getDerivedStateFromError(
      new Error("Failed to fetch dynamically imported module"),
    ).chunk,
  ).toBe(true);
  expect(RecoveryBoundary.getDerivedStateFromError(new Error("Storage failed")).chunk).toBe(false);
});

function waiting() {
  return Object.assign(new EventTarget(), {
    state: "installed" as ServiceWorkerState,
    postMessage: vi.fn<ServiceWorker["postMessage"]>(),
  });
}

it("waits for the requested worker to activate, including activation from another tab", async () => {
  const worker = waiting();
  const result = activate(worker as unknown as ServiceWorker);
  expect(worker.postMessage).toHaveBeenCalledWith("activate");
  worker.state = "activated";
  worker.dispatchEvent(new Event("statechange"));
  await expect(result).resolves.toBeUndefined();
  await expect(activate(worker as unknown as ServiceWorker)).resolves.toBeUndefined();
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
});

it("rejects outdated workers and removes a timed-out listener", async () => {
  vi.useFakeTimers();
  const worker = waiting();
  const remove = vi.spyOn(worker, "removeEventListener");
  const activation = activate(worker as unknown as ServiceWorker);
  vi.advanceTimersByTime(15000);
  await expect(activation).rejects.toThrow("could not be activated");
  expect(remove).toHaveBeenCalledOnce();
  worker.state = "redundant";
  await expect(activate(worker as unknown as ServiceWorker)).rejects.toThrow(
    "could not be activated",
  );
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
});

it("refreshes only a verified matching shell, preserving offline downloads and user data", async () => {
  const origin = "https://hockey.example";
  const entry = { url: origin + "/index.html?__WB_REVISION__=app" };
  const shell = {
    keys: async () => [
      entry,
      { url: origin + "/assets/arena.js" },
      { url: origin + "/voices/sprite.mp3" },
      { url: "https://other.example/index.html" },
    ],
    put: vi.fn<Cache["put"]>(),
  };
  const caches = { has: async () => true, open: vi.fn(async () => shell) };
  const registration = {
    active: { scriptURL: origin + "/sw.js" },
    scope: origin + "/",
    update: vi.fn<ServiceWorkerRegistration["update"]>(),
  };
  const navigator = { onLine: false, serviceWorker: { getRegistration: async () => registration } };
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal("window", { caches });
  vi.stubGlobal("location", { origin });
  vi.stubGlobal("caches", caches);
  vi.stubGlobal("document", {
    querySelector: () => ({ src: origin + "/assets/index-current.js" }),
  });
  const fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal("fetch", fetch);
  await expect(refreshShell()).rejects.toThrow("Offline");
  expect(fetch).not.toHaveBeenCalled();
  navigator.onLine = true;
  fetch.mockResolvedValueOnce(new Response("error", { status: 503 }));
  await expect(refreshShell()).rejects.toThrow("No replacement");
  const html = (build: string) =>
    new Response('<script type="module" src="/assets/index-' + build + '.js"></script>', {
      headers: { "Content-Type": "text/html" },
    });
  fetch.mockResolvedValueOnce(html("future"));
  await refreshShell();
  expect(caches.open).not.toHaveBeenCalled();
  fetch.mockResolvedValueOnce(html("current"));
  await refreshShell();
  expect(caches.open).toHaveBeenCalledWith("workbox-precache-v2-" + registration.scope);
  expect(shell.put).toHaveBeenCalledTimes(1);
  expect(shell.put).toHaveBeenCalledWith(entry, expect.any(Response));
});

it("shows only bullet text for the waiting version, with no invented changes", () => {
  const versions = [
    { version: "2.0.0", notes: ["Later release"] },
    {
      version: "1.2.0",
      notes: ["Watch from the glass", "", false, "Watch from the glass", "View line changes"],
    },
  ];
  expect(releaseNotes(versions, "1.2.0")).toEqual(["Watch from the glass", "View line changes"]);
  expect(releaseNotes(versions, "1.1.0")).toEqual([]);
  expect(releaseNotes({}, "1.2.0")).toEqual([]);
});
