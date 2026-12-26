import { afterEach, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { arenaFiles, inspectArena, removeArena, saveArena } from "./arenaOffline";

const arena = "/assets/arena-hL6x_a-1.js";
const three = "/assets/three-xxCD3_4.js";
const crowd = "/people/fans/repaired.bin";
const files = [
  arena,
  three,
  crowd,
  "/people/business-male-01.glb",
  "/people/business-male-01.webp",
];
const list = "/arena-files.json";
const response = (path: string) =>
  new Response(
    path.endsWith(".js") ? "export const rink = 1" : new Uint8Array(readFileSync("public" + path)),
    {
      headers: {
        "content-type": path.endsWith(".js") ? "text/javascript" : "application/octet-stream",
        vary: "Origin",
      },
    },
  );

// Model the browser's first page load, with no controller to intercept fetch
// and no lazy import expected to run again for previously loaded modules.
function tab() {
  const data = new Map<string, Response>();
  const cache = {
    match: async (path: string, options?: CacheQueryOptions) => {
      const entry = data.get(path);
      if (entry?.headers.get("vary") === "Origin" && !options?.ignoreVary) return;
      return entry?.clone();
    },
    put: async (path: string, entry: Response) => {
      data.set(path, entry.clone());
    },
    delete: async (path: string) => data.delete(path),
  };
  const storage = {
    has: async () => !!data.size,
    open: vi.fn(async () => cache),
    delete: vi.fn(async () => data.clear()),
  };
  const site = {
    online: true,
    paths: files,
    failures: new Map<string, Response>(),
  };
  const network = vi.fn(async (path: string) => {
    if (!site.online) throw Error("Offline");
    if (path === list + "?current=1") return Response.json(site.paths);
    return site.failures.get(path)?.clone() ?? response(path);
  });
  vi.stubGlobal("caches", storage);
  vi.stubGlobal("fetch", network);
  vi.stubGlobal("navigator", { serviceWorker: { controller: null } });
  return { storage, site, data, cache, network };
}
afterEach(() => vi.unstubAllGlobals());

it("requires local hashed bundles alongside the public people inventory", () => {
  const inventory = JSON.parse(readFileSync("public/arena-files.json", "utf8")) as string[];
  expect(() => arenaFiles(inventory)).toThrow();
  expect(() => arenaFiles([arena, ...inventory])).toThrow();
  expect(() => arenaFiles([three, ...inventory])).toThrow();
  expect(arenaFiles([...inventory, arena, three])).toEqual([arena, three, ...inventory].sort());
  for (const path of [arena, "//example.test/file.bin", "/people/../data.glb", "/assets/menu.js"])
    expect(() => arenaFiles([...files, path])).toThrow();
});

it("validates the complete people inventory and replaces damaged binary responses", async () => {
  const { data, site, network } = tab();
  const inventory = JSON.parse(readFileSync("public/arena-files.json", "utf8")) as string[];
  site.paths = [arena, three, ...inventory];
  await saveArena();
  expect(await inspectArena()).toEqual({
    files: site.paths.length,
    cached: site.paths.length,
    ready: true,
  });
  const damaged = [crowd, "/people/fans/crowd.bin", files[3], files[4]];
  for (const path of damaged) data.set(path, new Response("Bad cache entry"));
  expect((await inspectArena()).cached).toBe(site.paths.length - damaged.length);
  network.mockClear();
  await saveArena();
  expect(network.mock.calls.map(([path]) => path)).toEqual([
    list + "?current=1",
    ...damaged.sort(),
  ]);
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
