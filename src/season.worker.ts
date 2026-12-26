import { simulate, box, type Game } from "@blipit/engine";

// The same engine handles one game at a time. Wait for the UI to record it
// before dispatching another, so Stop never drops a completed result.
self.onmessage = ({ data }: MessageEvent<Game>) => {
  try {
    self.postMessage({ box: box(simulate(data)) });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : "Game simulation failed." });
  }
};
