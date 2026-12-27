import { afterEach, expect, it, vi } from "vitest";
import { canFloat, openFloating } from "./floating";
import { drawFloatingFrame, type FloatingInfo } from "./floatingFrame";

const game: FloatingInfo = {
  teams: [
    { abbr: "AWY", primary: "#123456" },
    { abbr: "HME", primary: "#ffffff" },
  ],
  frame: { score: [1, 2], clock: 208.6 },
  period: "P2",
  paused: true,
  replay: false,
  over: false,
  prompt: "",
};
function canvas() {
  const text: string[] = [];
  const colors: string[] = [];
  const ctx = {
    fillStyle: "",
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    measureText: (label: string) => ({ width: label.length * 14 }),
    fillText(label: string) {
      text.push(label);
      colors.push(this.fillStyle);
    },
  };
  const source = Object.assign(new EventTarget(), {
    width: 360,
    height: 640,
    dataset: {} as DOMStringMap,
  }) as HTMLCanvasElement;
  return { text, colors, ctx: ctx as unknown as CanvasRenderingContext2D, source };
}
it("composes a center-cropped rink, contrasting scoreboard and the exact broadcast clock", () => {
  const { ctx, text, colors, source } = canvas();
  drawFloatingFrame(ctx, source, game);
  expect(ctx.drawImage).toHaveBeenCalledWith(source, 0, 236.75, 360, 166.5, 0, 0, 640, 296);
  expect(text).toEqual(["AWY", "1", "HME", "2", "P2", "3:29", "Paused"]);
  expect(colors.slice(0, 4)).toEqual(["#ffffff", "#ffffff", "#000000", "#000000"]);
});
it("prioritizes manager calls, shows replay frames independently, and distinguishes shootouts and finals", () => {
  const show = (options: Partial<FloatingInfo>) => {
    const { ctx, text, source } = canvas();
    drawFloatingFrame(ctx, source, { ...game, prompt: "Match lines", ...options });
    return text;
  };
  expect(show({}).at(-1)).toBe("Your call · Match lines");
  expect(show({ replay: true, over: true, frame: { clock: 65, score: [0, 1] } })).toEqual([
    "AWY",
    "0",
    "HME",
    "1",
    "P2",
    "1:05",
    "Replay · Paused",
  ]);
  expect(show({ replay: true, paused: false }).at(-1)).toBe("Replay");
  const frame = { clock: 0, score: [3, 3], attempts: [2, 2], shootout: [2, 1] };
  expect(show({ frame, prompt: "", paused: false }).slice(-2)).toEqual(["SO", "2–1"]);
  expect(show({ frame: { ...frame, score: [4, 3] }, prompt: "", over: true }).slice(-2)).toEqual([
    "SO",
    "Final",
  ]);
});

function setup() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  const { ctx, source, text } = canvas();
  const stop = vi.fn(),
    onOpen = vi.fn(),
    onClose = vi.fn();
  const stream = { getTracks: () => [{ stop }] };
  class Canvas {
    getContext() {
      return ctx;
    }
    captureStream() {
      return stream;
    }
  }
  class Video {
    srcObject: unknown;
    onleavepictureinpicture: (() => void) | null = null;
    async play() {}
    async requestPictureInPicture() {}
  }
  const video = new Video();
  const exitPictureInPicture = vi.fn(async () => {});
  const doc = {
    pictureInPictureEnabled: true,
    pictureInPictureElement: null as Video | null,
    exitPictureInPicture,
    createElement: (type: string) => (type === "video" ? video : new Canvas()),
  };
  vi.stubGlobal("document", doc);
  vi.stubGlobal("HTMLCanvasElement", Canvas);
  vi.stubGlobal("HTMLVideoElement", Video);
  const paint = () => source.dispatchEvent(new Event("floating-frame"));
  const open = () => openFloating(source, game, onOpen, onClose);
  return { open, paint, source, video, ctx, doc, stop, text, onOpen, onClose };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it("declines an unavailable or policy-disabled floating window before recording", () => {
  expect(canFloat()).toBe(false);
  const { doc, open } = setup();
  expect(canFloat()).toBe(true);
  doc.pictureInPictureEnabled = false;
  expect(canFloat()).toBe(false);
  expect(open).toThrow("unavailable");
});
it("waits for fresh WebGL pixels and retains a paused frame without any timer or repeat copies", async () => {
  const { open, onOpen, paint, ctx, source, video, onClose, stop, text } = setup();
  const request = vi.fn();
  source.addEventListener("capture-frame", request);
  const handle = open();
  expect(request).toHaveBeenCalledTimes(1);
  expect(onOpen).not.toHaveBeenCalled();
  paint();
  await vi.advanceTimersByTimeAsync(5000);
  expect(onOpen).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  handle.update({ ...game });
  expect(ctx.drawImage).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledOnce();
  // A camera change repaints once even with the game still paused.
  paint();
  expect(ctx.drawImage).toHaveBeenCalledTimes(2);
  handle.update({ ...game, prompt: "Match lines" });
  paint();
  expect(request).toHaveBeenCalledTimes(2);
  expect(text.at(-1)).toBe("Your call · Match lines");
  handle.update({ ...game, paused: false });
  paint();
  paint();
  vi.advanceTimersByTime(34);
  paint();
  expect(ctx.drawImage).toHaveBeenCalledTimes(5);
  video.onleavepictureinpicture?.();
  expect(onClose).toHaveBeenCalledWith(false);
  expect(video.srcObject).toBeNull();
  expect(source.dataset.floating).toBeUndefined();
  handle.dispose();
  expect(stop).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(34);
  paint();
  expect(ctx.drawImage).toHaveBeenCalledTimes(5);
});
it.each(["no frame", "permission denied"])("releases the stream after %s", async (reason) => {
  const { open, video, paint, onClose, onOpen, stop } = setup();
  if (reason === "permission denied")
    video.requestPictureInPicture = vi.fn().mockRejectedValue(Error("Denied"));
  open();
  if (reason === "permission denied") paint();
  await vi.advanceTimersByTimeAsync(4300);
  expect(onOpen).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledWith(true);
  expect(stop).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});
it("closes a late window after unmount without ever closing another video", async () => {
  const { open, video, paint, doc, onOpen, onClose, stop } = setup();
  const pending = Promise.withResolvers<void>();
  video.requestPictureInPicture = vi.fn(() => pending.promise);
  const handle = open();
  paint();
  await vi.advanceTimersByTimeAsync(0);
  expect(video.requestPictureInPicture).toHaveBeenCalledOnce();
  doc.pictureInPictureElement = {
    ...video,
    play: video.play,
    requestPictureInPicture: video.requestPictureInPicture,
  };
  handle.dispose();
  expect(doc.exitPictureInPicture).not.toHaveBeenCalled();
  doc.pictureInPictureElement = video;
  pending.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(doc.exitPictureInPicture).toHaveBeenCalledOnce();
  expect(onOpen).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(stop).toHaveBeenCalledOnce();
});
