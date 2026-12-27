import {
  CanvasTexture,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  InstancedMesh,
  PerspectiveCamera,
  Scene,
  SkinnedMesh,
  SRGBColorSpace,
  Texture,
  WebGLRenderer,
  type Object3D,
  type ColorRepresentation,
} from "three";
import { pixelLimits, resolveQuality, type BufferLimit, type Quality } from "../quality";
import { FrameGovernor } from "./FrameGovernor";

export function artwork(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Drawing is unavailable on this device.");
  paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export function lightStage(scene: Scene, bounce: ColorRepresentation = 0xbbcede) {
  const fill = new HemisphereLight(0xd9eaff, bounce, 1.45);
  const key = new DirectionalLight(0xfff8f2, 1.6);
  key.position.set(-4, 10, 5);
  const rim = new DirectionalLight(0x92caff, 1.15);
  rim.position.set(2, 4, -6);
  scene.add(key, rim, fill);
  return { key, rim, fill };
}
export function recycle(root: Object3D) {
  const resources = new Set<{ dispose(): void }>();
  root.traverse((node) => {
    if (node instanceof InstancedMesh) resources.add(node);
    if (node instanceof SkinnedMesh) resources.add(node.skeleton);
    if (node instanceof Mesh) {
      resources.add(node.geometry);
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        resources.add(material);
        for (const prop of Object.values(material))
          if (prop instanceof Texture) resources.add(prop);
      }
    }
  });
  for (const resource of resources) resource.dispose();
}

/** Owns only the canvas and resources. An adapter supplies the simulation's clock and scene. */
export class Venue {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(45, 1, 0.08, 600);
  readonly renderer: WebGLRenderer;
  private governor?: FrameGovernor;
  private readonly limit: BufferLimit;
  private observer: ResizeObserver;
  private request = 0;
  private backgroundFrame?: () => void;
  private last = 0;
  private failed = false;
  private stale = true;
  private quality: Quality = "Auto";
  private level = resolveQuality(this.quality);
  constructor(
    readonly canvas: HTMLCanvasElement,
    private error: (message: string) => void,
  ) {
    const context = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!context)
      throw new Error("This view needs WebGL 2. Enable hardware acceleration or use Classic.");
    this.renderer = new WebGLRenderer({ canvas, context, antialias: true });
    const size = context.getParameter(context.MAX_RENDERBUFFER_SIZE) as number;
    const viewport = context.getParameter(context.MAX_VIEWPORT_DIMS) as Int32Array;
    this.limit = { width: Math.min(size, viewport[0]), height: Math.min(size, viewport[1]) };
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(canvas);
    this.resize();
    canvas.addEventListener("webglcontextlost", this.lost);
  }
  private lost = () => {
    this.failed = true;
    this.error("3D lost its graphics connection. Switch back to 3D to try again.");
  };
  invalidate = () => {
    this.stale = true;
  };
  setQuality(quality: Quality) {
    if (this.quality !== quality) {
      this.quality = quality;
      this.resize();
    }
    return this.level;
  }
  private resize = () => {
    const w = Math.max(2, this.canvas.clientWidth),
      h = Math.max(2, this.canvas.clientHeight);
    const adaptive = this.quality === "Auto";
    this.level = resolveQuality(this.quality);
    this.canvas.dataset.quality = this.level;
    const limits = pixelLimits(this.level, adaptive, devicePixelRatio, w, h, this.limit);
    // Update size and ratio together, avoiding an oversized allocation at the previous size.
    const apply = (ratio: number) => {
      this.renderer.setDrawingBufferSize(w, h, ratio);
      this.stale = true;
    };
    this.governor = adaptive ? new FrameGovernor(limits, apply) : undefined;
    apply(limits.max);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };
  start(draw: (now: number, delta: number, dirty: boolean) => boolean) {
    const step = (now: number) => {
      if (this.failed) return;
      const delta = (now - this.last) / 1000;
      this.last = now;
      try {
        const fresh = draw(now, Math.min(0.1, delta), this.stale);
        if (fresh || this.stale) {
          this.renderer.render(this.scene, this.camera);
          if (this.canvas.hasAttribute("data-floating"))
            this.canvas.dispatchEvent(new Event("floating-frame"));
          this.stale = false;
          this.governor?.sample(delta);
        }
      } catch {
        this.error("The graphics device could not draw this view. Try lower quality or Classic.");
        return;
      }
      this.request = requestAnimationFrame(step);
    };
    // A hidden tab can suspend RAF while the floating video is still visible.
    // Reuse the match's capture requests instead of starting a background timer.
    this.backgroundFrame = () => {
      if (!document.hidden || !this.canvas.hasAttribute("data-floating")) return;
      cancelAnimationFrame(this.request);
      step(performance.now());
    };
    this.canvas.addEventListener("capture-frame", this.backgroundFrame);
    this.request = requestAnimationFrame(step);
  }
  dispose() {
    if (this.backgroundFrame)
      this.canvas.removeEventListener("capture-frame", this.backgroundFrame);
    cancelAnimationFrame(this.request);
    this.canvas.removeEventListener("webglcontextlost", this.lost);
    this.observer.disconnect();
    recycle(this.scene);
    this.renderer.dispose();
  }
}
