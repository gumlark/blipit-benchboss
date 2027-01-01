import { afterEach, expect, it, vi } from "vitest";
import { createNarrator } from "@blipit/sports-core/sound";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("lets an opening name finish before an immediate result, but yields to a goal", async () => {
  vi.useFakeTimers();
  const spoken: string[] = [];
  const narrator = createNarrator("/", (line) => {
    if (line) spoken.push(line.text);
  });
  const shot = { speaker: "play_by_play" as const, parts: ["Toma.", "Shoots!"], priority: 2 };
  const result = { ...shot, parts: ["Wide."], continueAfter: "Toma.", priority: 3 };
  narrator.say([shot]);
  narrator.say([result]);
  expect(spoken).toEqual(["Toma. Shoots!"]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(spoken).toEqual(["Toma. Shoots!", "Wide."]);
  narrator.say([shot]);
  narrator.say([result]);
  narrator.say([{ ...shot, parts: ["Scores!"], priority: 5 }]);
  await vi.advanceTimersByTimeAsync(5000);
  expect(spoken.slice(2)).toEqual(["Toma. Shoots!", "Scores!"]);
  narrator.dispose();
});
it("an urgent call replaces a live one, then hands off to color without retaining stale lines", async () => {
  vi.useFakeTimers();
  const log: string[] = [];
  const narrator = createNarrator("/", (line) => {
    if (line) log.push(line.text);
  });
  const lead = { priority: 1, speaker: "play_by_play" as const, parts: ["Has it."] };
  narrator.say([lead]);
  narrator.say([
    { ...lead, priority: 5, parts: ["Goal!"] },
    { ...lead, speaker: "color", parts: ["A hat trick."] },
  ]);
  narrator.say([lead]);
  narrator.pause(true);
  await vi.advanceTimersByTimeAsync(5000);
  expect(log).toEqual(["Has it.", "Goal!"]);
  narrator.pause(false);
  await vi.advanceTimersByTimeAsync(5000);
  expect(log).toEqual(["Has it.", "Goal!", "A hat trick."]);
  narrator.dispose();
});
it("ignores a missing pack, sends the exact caption to local speech and cancels when muted", async () => {
  const speak = vi.fn<SpeechSynthesis["speak"]>(),
    cancel = vi.fn<SpeechSynthesis["cancel"]>(),
    caption = vi.fn();
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 })),
  );
  vi.stubGlobal("speechSynthesis", {
    speak,
    cancel,
    resume: vi.fn<SpeechSynthesis["resume"]>(),
    getVoices: () => [{ localService: true, name: "Guy", lang: "en-US" }],
  });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      text: string;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  const narrator = createNarrator("/", caption);
  const node = { context: { state: "running" } } as AudioNode;
  narrator.connect({ booth: node, pa: node });
  narrator.say([{ speaker: "play_by_play", parts: ["Slides it over."], priority: 1 }]);
  await vi.waitFor(() => expect(speak).toHaveBeenCalled());
  expect(speak.mock.calls[0][0].text).toBe(caption.mock.calls[0][0].text);
  narrator.configure({ voice: 0, pack: false, pa: 0 });
  expect(cancel).toHaveBeenCalled();
  narrator.dispose();
});
