import { vi } from "vitest";
export const arena = "/assets/arena-hL6x_a-1.js";
export const three = "/assets/three-xxCD3_4.js";
export const crowd = "/people/fans/repaired.bin";
export const files = [
  arena,
  three,
  crowd,
  "/people/business-male-01.glb",
  "/people/business-male-01.webp",
];
export const list = "/arena-files.json";
// Model the browser's first page load, with no controller to intercept fetch
// and no lazy import expected to run again for previously loaded modules.
export function openTab(response: (path: string) => Response) {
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
