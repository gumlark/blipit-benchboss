import { afterEach, expect, it, vi } from "vitest";
import { keyOf, type VoiceManifest } from "@gumlark/blipit-voices";
import { rehearse, rehearsal } from "./rehearsal";

afterEach(() => vi.unstubAllGlobals());

function fixture(missing?: "key" | "file" | "full") {
  const manifest: VoiceManifest = {
    format: 1,
    styles: ["television", "radio"],
    clips: { play_by_play: {}, color: {} },
  };
  rehearsal.forEach(({ speaker, text }, i) => {
    if (i !== 1 || missing !== "key")
      manifest.clips[speaker][keyOf(text)] = String(i).padStart(12, "0");
  });
  vi.stubGlobal("navigator", { onLine: true } satisfies Pick<Navigator, "onLine">);
  const fetchClip: typeof fetch = async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    expect(url.startsWith("/hockey-review/")).toBe(true);
    if (
      (missing === "full" && url.endsWith("manifest.json")) ||
      (missing === "file" && url.endsWith("1.mp3"))
    )
      return new Response(null, { status: 404 });
    if (url.endsWith(".json")) return Response.json(manifest);
    return new Response(url, { headers: { "content-type": "audio/mpeg" } });
  };
  vi.stubGlobal("fetch", fetchClip);
  const heard: string[] = [];
  // Model only the Web Audio members used by the real Core player.
  const context: Partial<BaseAudioContext> = {
    state: "running",
    currentTime: 0,
    decodeAudioData: async (bytes) =>
      ({ duration: 1, url: new TextDecoder().decode(bytes) }) as AudioBuffer & { url: string },
    createGain() {
      const gain: Partial<GainNode> = {
        gain: { value: 1 } as AudioParam,
        connect: () => booth,
        disconnect() {},
      };
      return gain as GainNode;
    },
    createBufferSource() {
      const source: Partial<AudioBufferSourceNode> = {
        buffer: null,
        connect: () => booth,
        start() {
          heard.push((source.buffer as AudioBuffer & { url: string }).url);
          queueMicrotask(() =>
            source.onended?.call(source as AudioBufferSourceNode, new Event("ended")),
          );
        },
      };
      return source as AudioBufferSourceNode;
    },
  };
  const booth = { context: context as BaseAudioContext } as AudioNode;

  return { booth, heard };
}

it.each(["television", "radio"] as const)(
  "plays both hockey roles in order on %s with just the starter",
  async (style) => {
    const { booth, heard } = fixture("full");
    const captions: string[] = [];
    expect(
      await rehearse(booth, style, (text) => captions.push(text), new AbortController().signal),
    ).toBe(true);
    expect(heard).toEqual(
      [0, 1, 2, 3, 4].map((i) => "/hockey-review/" + String(i).padStart(12, "0") + ".mp3"),
    );
    expect(captions.map((text) => text.split(" · ")[0])).toEqual([
      "Walt",
      "Jim",
      "Walt",
      "Walt",
      "Jim",
      "",
    ]);
  },
);
it.each(["key", "file"] as const)(
  "stops on a missing Jim %s without substituting live voices",
  async (missing) => {
    const { booth, heard } = fixture(missing);
    const caption = vi.fn();
    expect(await rehearse(booth, "radio", caption, new AbortController().signal)).toBe(false);
    expect(heard).toHaveLength(missing === "key" ? 0 : 1);
    expect(caption).toHaveBeenLastCalledWith("");
  },
);
