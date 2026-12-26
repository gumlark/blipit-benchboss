import type { Announcer, Cue } from "./types";

// Adapted from Legends' booth/recorded/{library,engine}. One cached bank can serve
// many calls. Address in source samples, because decodeAudioData resamples.
export const keyOf = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9']+/g, " ")
    .trim();

type Window = [bank: number, start: number, length: number];
export type VoiceManifest = {
  version: 1;
  banks: string[];
  clips: Record<Announcer, Record<string, Window>>;
};
export function findClips(manifest: VoiceManifest, speaker: Announcer, parts: readonly string[]) {
  const known = manifest.clips[speaker];
  const result: Window[] = [];
  for (const text of parts) {
    const cue = known?.[keyOf(text)];
    if (
      !Array.isArray(cue) ||
      cue.length !== 3 ||
      !cue.every(Number.isSafeInteger) ||
      !manifest.banks[cue[0]] ||
      cue[1] < 0 ||
      cue[2] <= 0 ||
      cue[2] > 24_000 * 30
    )
      return null;
    result.push(cue);
  }
  return result.length ? result : null;
}

export function createLibrary(url: string, ctx: BaseAudioContext) {
  let fetching: Promise<VoiceManifest | null> | undefined;
  let retryAfter = 0;
  const lifetime = new AbortController();
  const banks = new Map<string, Promise<AudioBuffer | null>>();
  const missing = new Map<string, number>();
  async function request(name: string) {
    const timeout = new AbortController();
    const stop = () => timeout.abort();
    const timer = setTimeout(stop, 6000);
    if (lifetime.signal.aborted) stop();
    lifetime.signal.addEventListener("abort", stop);
    try {
      const response = await fetch(url + name, { signal: timeout.signal });
      if (!response.ok) throw Error("Voice bank unavailable");
      return await response.arrayBuffer();
    } finally {
      clearTimeout(timer);
      lifetime.signal.removeEventListener("abort", stop);
    }
  }
  const manifest = () => {
    if (performance.now() < retryAfter) return Promise.resolve(null);
    return (fetching ??= request("manifest.json")
      .then((bytes) => {
        const value = JSON.parse(new TextDecoder().decode(bytes)) as VoiceManifest;
        if (
          value?.version !== 1 ||
          !value.clips ||
          !Array.isArray(value.banks) ||
          !value.banks.every((n) => /^[a-f0-9]{16}\.mp3$/.test(n))
        )
          throw Error("Bad voice manifest");
        return value;
      })
      .catch(() => {
        retryAfter = performance.now() + 30000;
        fetching = undefined;
        return null;
      }));
  };
  function read(name: string) {
    const previous = banks.get(name);
    if ((missing.get(name) ?? 0) > performance.now()) return Promise.resolve(null);
    const task =
      previous ??
      request(name)
        .then((bytes) => ctx.decodeAudioData(bytes))
        .catch(() => {
          banks.delete(name);
          missing.set(name, performance.now() + 30000);
          return null;
        });
    banks.delete(name);
    banks.set(name, task);
    for (const old of banks.keys()) {
      if (banks.size <= 3) break;
      banks.delete(old);
    }
    return task;
  }
  return {
    warm: () => void manifest().then((m) => (m?.banks[0] ? read(m.banks[0]) : null)),
    async load(cue: Cue, allowAlternate: boolean, signal: AbortSignal) {
      const data = await manifest();
      if (!data || signal.aborted) return null;
      let parts = cue.parts;
      let entries = findClips(data, cue.speaker, parts);
      if (!entries && allowAlternate && cue.fallback) {
        parts = cue.fallback;
        entries = findClips(data, cue.speaker, parts);
      }
      if (!entries) return null;
      const segments = await Promise.all(
        entries.map(async ([bank, start, length]) => {
          const clip = await read(data.banks[bank]);
          if (!clip || signal.aborted) return null;
          const scale = clip.sampleRate / 24000;
          const from = Math.round(start * scale);
          const size = Math.round(length * scale);
          if (from + size > clip.length) return null;
          const output = ctx.createBuffer(1, size, clip.sampleRate);
          output.getChannelData(0).set(clip.getChannelData(0).subarray(from, from + size));
          return output;
        }),
      );
      if (!segments.every((part): part is AudioBuffer => part !== null)) return null;
      return { segments, parts };
    },
    dispose() {
      lifetime.abort();
      banks.clear();
    },
  };
}

// If the recording misses airtime, use a device voice. Never start a late decode.
export const inTime = <T>(work: Promise<T>, ms: number, signal: AbortSignal): Promise<T | null> =>
  new Promise((resolve) => {
    const giveUp = () => settle(null);
    const timer = setTimeout(giveUp, ms);
    const settle = (value: T | null) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", giveUp);
      resolve(value);
    };
    if (signal.aborted) return giveUp();
    signal.addEventListener("abort", giveUp, { once: true });
    work.then(settle, giveUp);
  });
