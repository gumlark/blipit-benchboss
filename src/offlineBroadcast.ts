type Asset = { path: string; bytes: number; digest: string };
declare const __ICE_AUDIO__: Asset[];
const cacheName = "ice-broadcast-v1";
const assets = __ICE_AUDIO__;
export const packMB = (assets.reduce((n, f) => n + f.bytes, 0) / 1000000).toFixed(1);
type Connection = EventTarget & { type?: string; saveData?: boolean };
type Phase =
  | "idle"
  | "saving"
  | "paused"
  | "stopping"
  | "ready"
  | "failed"
  | "removing"
  | "unavailable"
  | "waiting";
const preference = "ice:offline-broadcast";
function readPreference(key: string, fallback: boolean) {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "true";
  } catch {
    return fallback;
  }
}
function remember(key: string, flag: boolean) {
  try {
    localStorage.setItem(key, String(flag));
  } catch {
    /* Keep the choice in memory. */
  }
}
const connection =
  typeof navigator !== "undefined"
    ? (navigator as Navigator & { connection?: Connection }).connection
    : undefined;
export const identifiesNetwork = !!connection?.type && connection.type !== "unknown";
let automatic = readPreference(preference, true);
let snapshot = {
  phase: "idle" as Phase,
  cached: 0,
  total: assets.length,
  wifi: readPreference(preference + ":wifi", true) && identifiesNetwork,
};
export function getPack() {
  return snapshot;
}
const listeners = new Set<() => void>();
export function observePack(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function set(phase: Phase, cached = snapshot.cached) {
  snapshot = { ...snapshot, phase, cached };
  listeners.forEach((listener) => listener());
}
let active: AbortController | undefined;
let initialized = false;
let requested = false;
function permit(value: boolean) {
  automatic = value;
  remember(preference, value);
}
export function stopBroadcastDownload() {
  permit(false);
  if (active) {
    set("stopping");
    active.abort();
  } else set("paused");
}
export function chooseWiFi(value: boolean) {
  remember(preference + ":wifi", value);
  snapshot = { ...snapshot, wifi: value };
  set(snapshot.phase);
  if (automatic) void synchronize();
}
export function networkAllows(wifi: boolean, network?: { type?: string; saveData?: boolean }) {
  if (network?.saveData) return false;
  return wifi ? ["wifi", "ethernet"].includes(network?.type ?? "") : network?.type !== "none";
}
export async function verifyAudio(f: Asset, response: Response) {
  if (!response.ok || response.redirected) throw Error("Broadcast file unavailable");
  const body = await response.arrayBuffer();
  if (body.byteLength !== f.bytes) throw Error("Incomplete broadcast file");
  const hash = await crypto.subtle.digest("SHA-256", body);
  const digest = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
  if (digest !== f.digest) throw Error("Wrong broadcast release");
  return new Response(body, {
    headers: {
      "Content-Type": f.path.endsWith(".json") ? "application/json" : "audio/mpeg",
      "X-Ice-File": digest,
    },
  });
}
async function synchronize(manual = false) {
  if (active && manual) requested = true;
  if (active || snapshot.phase === "removing") return;
  const job = new AbortController();
  active = job;
  const { signal } = job;
  let cache: Cache | undefined;
  try {
    cache = await caches.open(cacheName);
    const pending: Asset[] = [];
    for (const f of assets) {
      const hit = await cache.match(f.path);
      if (hit?.headers.get("X-Ice-File") !== f.digest) pending.push(f);
    }
    manual = manual || requested;
    requested = false;
    const cached = assets.length - pending.length;
    if (signal.aborted) return set("paused", cached);
    if (!pending.length) return set("ready", cached);
    if (!manual && !automatic) return set(cached ? "paused" : "idle", cached);
    if (!manual && (!navigator.onLine || !networkAllows(snapshot.wifi, connection)))
      return set("waiting", cached);
    if (manual) permit(true);
    set("saving", cached);
    for (const f of pending) {
      signal.throwIfAborted();
      if (!manual && !networkAllows(snapshot.wifi, connection)) return set("waiting");
      const response = await fetch(f.path + "?save=" + f.digest.slice(0, 12), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        cache: "no-store",
      });
      const checked = await verifyAudio(f, response);
      signal.throwIfAborted();
      await cache.put(f.path, checked);
      set(signal.aborted ? "paused" : "saving", snapshot.cached + 1);
      signal.throwIfAborted();
    }
    set("ready");
  } catch {
    set(signal.aborted ? "paused" : cache ? "failed" : "unavailable");
  } finally {
    active = undefined;
    requested = false;
  }
}
export async function removeBroadcast() {
  if (active || snapshot.phase === "removing") return;
  permit(false);
  set("removing");
  try {
    await caches.delete(cacheName);
    set("idle", 0);
  } catch {
    set("unavailable");
  }
}
export function downloadBroadcast() {
  return synchronize(true);
}
export function prepareBroadcast() {
  if (initialized) return;
  initialized = true;
  const resume = () => {
    if (automatic && snapshot.phase !== "ready") void synchronize();
  };
  window.addEventListener("online", resume);
  connection?.addEventListener?.("change", resume);
  void synchronize();
}
