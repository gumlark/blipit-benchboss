import { afterEach, expect, it, vi } from "vitest";
import { arena, three, crowd, files, list, openTab } from "../fixtures/arenaCache";
import { arenaFiles, inspectArena, removeArena, saveArena } from "./arenaOffline";
afterEach(() => vi.unstubAllGlobals());

// Tiny container headers exercise validation without loading the real arena.
// The integration suite still verifies every deployed binary.
function response(path: string) {
  const script = path.endsWith(".js");
  const body = path.endsWith(".glb")
    ? [103, 108, 84, 70, 2, 0, 0, 0, 12, 0, 0, 0]
    : path.endsWith(".webp")
      ? [82, 73, 70, 70, 4, 0, 0, 0, 87, 69, 66, 80]
      : [70, 66, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
  return new Response(script ? "export const rink = 1" : new Uint8Array(body), {
    headers: {
      "content-type": script ? "text/javascript" : "application/octet-stream",
      vary: "Origin",
    },
  });
}
const tab = () => openTab(response);
it("rejects malformed inventories, missing bundles and duplicate paths", () => {
  for (const value of [
    null,
    [42],
    files.slice(1),
    [...files, arena],
    [...files, "/people/../bad.bin"],
  ])
    expect(() => arenaFiles(value)).toThrow();
  expect(arenaFiles(files)).toEqual([...files].sort());
});
it("downloads both scripts explicitly on a first install and inspects the result offline", async () => {
  const { data, storage, network, site } = tab();
  await Promise.all([saveArena(), saveArena()]);
  expect(storage.open).toHaveBeenCalledWith("ice-arena-v1");
  expect(network.mock.calls.map(([path]) => path)).toEqual([
    list + "?current=1",
    ...files.slice().sort(),
  ]);
  expect([...data.keys()].sort()).toEqual([...files, list].sort());
  site.online = false;
  vi.stubGlobal("navigator", { onLine: false });
  network.mockClear();
  expect(await inspectArena()).toEqual({ files: 5, cached: 5, ready: true });
  expect(network).not.toHaveBeenCalled();
  data.delete(three);
  expect(await inspectArena()).toEqual({ files: 5, cached: 4, ready: false });
  await removeArena();
  expect(storage.delete).toHaveBeenCalledTimes(1);
  expect(storage.delete).toHaveBeenCalledWith("ice-arena-v1");
});

it("repairs a partial download and skips valid responses already saved by the worker", async () => {
  const { data, site, network } = tab();
  data.set(three, response(three));
  data.set(crowd, new Response(""));
  site.failures.set(
    arena,
    new Response("<html>Fallback</html>", { headers: { "content-type": "text/html" } }),
  );
  await expect(saveArena()).rejects.toThrow();
  expect(data.has(arena)).toBe(false);
  expect(network.mock.calls.map(([path]) => path)).not.toContain(three);
  expect(await inspectArena()).toEqual({ files: 5, cached: 4, ready: false });
  site.failures.clear();
  network.mockClear();
  await saveArena();
  expect(network.mock.calls.map(([path]) => path)).toEqual([list + "?current=1", arena]);
  expect((await inspectArena()).ready).toBe(true);
});

it("uses current content hashes after a deployment without deleting an open tab's scripts", async () => {
  const { data, site, network } = tab();
  await saveArena();
  const next = "/assets/arena-new123.js";
  site.paths = files.map((path) => (path === arena ? next : path));
  expect((await inspectArena()).ready).toBe(false);
  network.mockClear();
  await saveArena();
  expect(network.mock.calls.map(([path]) => path)).toEqual([list + "?current=1", next]);
  expect(data.has(arena)).toBe(true);
  expect(data.has(next)).toBe(true);
  site.online = false;
  expect((await inspectArena()).ready).toBe(true);
});

it("checks the saved responses and rejects a silent eviction, a failed server or disabled storage", async () => {
  const { data, site, cache } = tab();
  const put = cache.put;
  cache.put = async (path, entry) => {
    if (path !== three) await put(path, entry);
  };
  await expect(saveArena()).rejects.toThrow("Incomplete arena cache");
  cache.put = put;
  site.failures.set(three, new Response("missing", { status: 404 }));
  await expect(saveArena()).rejects.toThrow();
  expect(data.has(three)).toBe(false);
  vi.stubGlobal("caches", undefined);
  await expect(saveArena()).rejects.toThrow();
});
