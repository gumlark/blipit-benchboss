const name = "ice-arena-v1";
const manifest = "/arena-files.json";
const people = /^\/people\/(?:[\w-]+\/)*[\w-]+\.(bin|glb|webp)$/;
const code = /^\/assets\/(arena|three)-[\w-]+\.js$/;

/** Used by both the production build and the download. An older people-only
 * manifest cannot supply an offline 3D view on a fresh installation. */
export function arenaFiles(value: unknown): string[] {
  const required = new Set(["arena", "three", "glb", "webp", "bin"]);
  const files = new Set<string>();
  if (!Array.isArray(value)) throw Error("Invalid arena manifest");
  for (const path of value) {
    if (typeof path !== "string") throw Error("Invalid arena file");
    const kind = code.exec(path)?.[1] ?? people.exec(path)?.[1];
    if (!kind || files.has(path)) throw Error("Unexpected arena file");
    required.delete(kind);
    files.add(path);
  }
  if (required.size) throw Error("Incomplete arena manifest");
  return [...files].sort();
}

async function readFiles(cache?: Cache) {
  let response: Response | undefined;
  if (navigator.onLine !== false) {
    // A controlling worker may still have last release's precached list.
    response = await fetch(manifest + "?current=1", {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    }).catch(() => undefined);
  }
  response ??= await cache?.match(manifest);
  if (!response?.ok) throw Error("Arena manifest unavailable");
  return arenaFiles(await response.json());
}

async function valid(path: string, response?: Response) {
  if (!response || response.status !== 200 || response.redirected) return false;
  const type = response.headers.get("content-type") || "";
  // A missing route can return the HTML shell with a successful status.
  if (/html/i.test(type)) return false;
  const data = await response.arrayBuffer();
  if (data.byteLength === 0) return false;
  const prefix = new TextDecoder().decode(data.slice(0, 32));
  if (code.test(path))
    return /(?:java|ecma)script/i.test(type) && !prefix.trimStart().startsWith("<");
  if (data.byteLength < 12) return false;
  const view = new DataView(data);
  const size = view.getUint32(4, true);
  if (path.endsWith(".webp"))
    return (
      prefix.startsWith("RIFF") && view.getUint32(8) === 0x57454250 && size + 8 === data.byteLength
    );
  if (path.endsWith(".glb"))
    return prefix.startsWith("glTF") && size === 2 && view.getUint32(8, true) === data.byteLength;
  // Match the two crowd formats loaded by the shared spectator renderer.
  if (path.endsWith("/crowd.bin"))
    return (
      prefix.startsWith("BLPC") &&
      size > 0 &&
      size + 10 <= data.byteLength &&
      view.getUint16(size + 8) === 0x1f8b
    );
  return (
    path.endsWith("/repaired.bin") &&
    data.byteLength % 2 === 0 &&
    view.getUint16(0, true) === 0x4246 &&
    view.getUint16(2, true) === 1 &&
    view.getUint16(4, true) > 0
  );
}

async function missing(cache: Cache, files: string[]) {
  // Match the worker's static same-origin route. A module fetch can carry
  // an Origin header that a prior fetch of the same file did not include.
  const saved = await Promise.all(
    files.map(async (path) => valid(path, await cache.match(path, { ignoreVary: true }))),
  );
  return files.filter((_, i) => !saved[i]);
}

export async function inspectArena() {
  const cache = (await caches.has(name)) ? await caches.open(name) : undefined;
  const files = await readFiles(cache);
  const left = cache ? await missing(cache, files) : files;
  return { files: files.length, cached: files.length - left.length, ready: !left.length };
}

async function download() {
  const cache = await caches.open(name);
  const files = await readFiles(cache);
  // Remember the target release even if interrupted. The next inspection
  // recomputes the count from real responses, including offline on first use.
  await cache.put(manifest, Response.json(files));
  const left = await missing(cache, files);
  for (let i = 0; i < left.length; i += 6) {
    const results = await Promise.allSettled(
      left.slice(i, i + 6).map(async (path) => {
        // Evict an invalid response before CacheFirst gets the request.
        await cache.delete(path, { ignoreVary: true });
        const response = await fetch(path, { cache: "reload", signal: AbortSignal.timeout(20000) });
        if (!(await valid(path, response.clone()))) {
          await cache.delete(path, { ignoreVary: true });
          throw Error("Arena file unavailable");
        }
        await cache.put(path, response);
      }),
    );
    if (results.some((result) => result.status === "rejected"))
      throw Error("Arena download interrupted");
  }
  // Module imports can be satisfied from memory and never reach the worker.
  // Check the actual URLs served by the offline route, even on the first tab.
  if ((await missing(cache, files)).length) throw Error("Incomplete arena cache");
}

let pending: Promise<void> | undefined;
export function saveArena(): Promise<void> {
  return (pending ??= download().finally(() => {
    pending = undefined;
  }));
}

export async function removeArena(): Promise<void> {
  await pending?.catch(() => {});
  await caches.delete(name);
}
