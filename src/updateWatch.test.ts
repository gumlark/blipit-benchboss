import { afterEach, expect, it, vi } from "vitest";
import { observeUpdates } from "./updateWatch";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function environment() {
  vi.useFakeTimers();
  const page = Object.assign(new EventTarget(), { visibilityState: "hidden" });
  vi.stubGlobal("document", page);
  const registration = Object.assign(new EventTarget(), {
    active: null as ServiceWorker | null,
    waiting: null as ServiceWorker | null,
    installing: null as ServiceWorker | null,
    update: vi.fn(async () => {}),
  });
  const ready = vi.fn();
  const watch = () => observeUpdates(registration as unknown as ServiceWorkerRegistration, ready);
  return { page, registration, watch, ready };
}

const worker = () => new EventTarget() as ServiceWorker;

it("ignores first installation and follows multiple replacements without requiring a controller", () => {
  const { registration: r, watch, ready } = environment();
  const first = (r.installing = worker());
  const stop = watch();
  r.waiting = first;
  first.dispatchEvent(new Event("statechange"));
  r.active = first;
  r.waiting = null;
  first.dispatchEvent(new Event("statechange"));
  expect(ready).not.toHaveBeenCalled();
  for (const update of [worker(), worker()]) {
    r.installing = update;
    r.dispatchEvent(new Event("updatefound"));
    r.waiting = update;
    update.dispatchEvent(new Event("statechange"));
    update.dispatchEvent(new Event("statechange"));
    expect(ready).toHaveBeenLastCalledWith(update);
  }
  expect(ready).toHaveBeenCalledTimes(2);
  stop();
  r.waiting = worker();
  r.installing!.dispatchEvent(new Event("statechange"));
  r.dispatchEvent(new Event("updatefound"));
  expect(ready).toHaveBeenCalledTimes(2);
});

it("notices a waiting release and one still installing before registration resolved", () => {
  const { registration: r, watch, ready } = environment();
  r.active = worker();
  const first = (r.waiting = worker());
  const newer = (r.installing = worker());
  const stop = watch();
  expect(ready).toHaveBeenCalledWith(first);
  r.waiting = newer;
  newer.dispatchEvent(new Event("statechange"));
  expect(ready).toHaveBeenLastCalledWith(newer);
  expect(ready).toHaveBeenCalledTimes(2);
  stop();
});

it("checks on foreground and hourly, tolerates offline updates and cleans up", async () => {
  const { registration: r, page, watch } = environment();
  r.update.mockRejectedValueOnce(new Error("Offline"));
  const stop = watch();
  page.dispatchEvent(new Event("visibilitychange"));
  expect(r.update).not.toHaveBeenCalled();
  page.visibilityState = "visible";
  page.dispatchEvent(new Event("visibilitychange"));
  expect(r.update).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(3600000);
  expect(r.update).toHaveBeenCalledTimes(2);
  stop();
  await vi.advanceTimersByTimeAsync(3600000);
  page.dispatchEvent(new Event("visibilitychange"));
  expect(r.update).toHaveBeenCalledTimes(2);
});
