import { drawFloatingFrame, floatingSize, type FloatingInfo } from "./floatingFrame";

/** Match Legends' canvas-video checks, including WebKit's background stream limitation. */
export function canFloat(): boolean {
  return (
    typeof document !== "undefined" &&
    document.pictureInPictureEnabled === true &&
    typeof HTMLVideoElement !== "undefined" &&
    typeof HTMLVideoElement.prototype.requestPictureInPicture === "function" &&
    typeof HTMLCanvasElement !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function" &&
    !("webkitSetPresentationMode" in HTMLVideoElement.prototype)
  );
}

/** The live renderer owns the only animation loop. Copy before WebGL discards its
 * drawing buffer and let paused video retain its last frame without polling. */
export function openFloating(
  source: HTMLCanvasElement,
  initial: FloatingInfo,
  onOpen: () => void,
  onClose: (failed: boolean) => void,
) {
  if (!canFloat()) throw new Error("Floating video unavailable");
  const canvas = document.createElement("canvas");
  canvas.width = floatingSize.width;
  canvas.height = floatingSize.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("No video compositor");
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  const stream = canvas.captureStream();
  let info = initial;
  let closed = false;
  let starting = false;
  let last = -Infinity;
  const deadline = setTimeout(() => close(true), 4200);

  function detach() {
    if (document.pictureInPictureElement === video)
      void document.exitPictureInPicture().catch(() => {});
  }
  function dispose() {
    if (closed) return;
    closed = true;
    clearTimeout(deadline);
    delete source.dataset.floating;
    source.removeEventListener("floating-frame", paint);
    video.onleavepictureinpicture = null;
    video.onerror = null;
    detach();
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  }
  function close(failed: boolean) {
    if (closed) return;
    dispose();
    onClose(failed);
  }
  async function start() {
    try {
      await video.play();
      if (closed) return;
      await video.requestPictureInPicture();
      if (closed) return detach();
      clearTimeout(deadline);
      onOpen();
    } catch {
      close(true);
    }
  }
  const paint = () => {
    const now = performance.now();
    // The renderer sleeps on still frames. Keep its occasional one-shot redraws
    // (changing a seat, lens or lighting) even if the game clock is stopped.
    const stopped = info.paused || (!info.replay && (info.prompt || info.over));
    if (!stopped && now - last < 30) return;
    try {
      drawFloatingFrame(ctx, source, info);
      last = now;
      if (!starting) {
        starting = true;
        void start();
      }
    } catch {
      close(true);
    }
  };
  function refresh() {
    last = -Infinity;
    source.dispatchEvent(new Event("capture-frame"));
  }
  function update(next: FloatingInfo) {
    if (closed) return;
    const changed =
      next.frame !== info.frame ||
      next.paused !== info.paused ||
      next.replay !== info.replay ||
      next.prompt !== info.prompt ||
      next.over !== info.over;
    info = next;
    if (changed) refresh();
  }
  try {
    video.onleavepictureinpicture = () => close(false);
    video.onerror = () => close(true);
    video.srcObject = stream;
    source.dataset.floating = "true";
    source.addEventListener("floating-frame", paint);
    refresh();
  } catch (error) {
    dispose();
    throw error;
  }
  return { dispose, update };
}
