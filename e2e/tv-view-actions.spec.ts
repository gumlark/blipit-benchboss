import { expect, test, type Page } from "@playwright/test";

// Keep the trace small while exercising a live WebGL rink.
test.use({ trace: { mode: "retain-on-failure", screenshots: false } });

async function inspectPopout(page: Page) {
  // Read the actual PiP stream. The rink canvas alone has neither a clock
  // nor panels matching the two live team colors.
  return page.evaluate(() => {
    const video = document.pictureInPictureElement;
    if (!(video instanceof HTMLVideoElement) || video.readyState < 2) return;
    const stream = video.srcObject;
    if (!(stream instanceof MediaStream) || stream.getVideoTracks()[0]?.readyState !== "live")
      return;
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(video, 0, 0, 640, 360);
    const patch = (x: number, y: number, w: number, h: number) => {
      const { data } = ctx.getImageData(x, y, w, h);
      let dark = 255,
        bright = 0;
      for (let i = 0; i < data.length; i += 4) {
        const light = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
        dark = Math.min(dark, light);
        bright = Math.max(bright, light);
      }
      return bright - dark > 60;
    };
    const teams = Array.from(document.querySelectorAll(".score-dial .tv-team"));
    const shown = teams.map((team, i) => {
      const x = 172 * i + 8;
      const rgb = getComputedStyle(team).backgroundColor.match(/\d+/g)!.map(Number);
      const pixel = ctx.getImageData(x, 303, 1, 1).data;
      return rgb.every((v, c) => Math.abs(v - pixel[c]) < 25) && patch(x, 300, 156, 56);
    });
    return {
      muted: video.muted,
      inline: video.playsInline,
      size: [video.videoWidth, video.videoHeight],
      rink: patch(16, 80, 608, 192),
      teams: shown,
      period: patch(350, 300, 118, 56),
      clock: patch(470, 300, 162, 56),
      decision: patch(190, 2, 260, 42),
    };
  });
}

async function rinkPixels(page: Page) {
  return page.evaluate(() => {
    const video = document.pictureInPictureElement as HTMLVideoElement;
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 8;
    const ctx = canvas.getContext("2d")!;
    // Exclude the score and notice. A timer or banner update isn't a camera cut.
    ctx.drawImage(video, 0, 60, 640, 220, 0, 0, 16, 8);
    return Array.from(ctx.getImageData(0, 0, 16, 8).data);
  });
}

test(
  "View keeps the score and pending decision through keyboard fullscreen and browser pop-out",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    test.setTimeout(150000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.getByLabel("Game seed").fill("winter0");
    await page.getByRole("radio", { name: /^Away \(/ }).check();
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await expect(button("Press high")).toBeVisible();
    await button("Pause").click();
    await button("3D").click();

    const arena = page.locator(".picture.arena");
    await expect(arena.locator("canvas").first()).toBeVisible({ timeout: 60000 });
    const dial = arena.locator(".score-dial");
    const view = arena.getByRole("group", { name: "View", exact: true });
    const pop = view.getByRole("button", { name: "Pop out", exact: true });
    const full = view.getByRole("button", { name: "Full screen", exact: true });
    const exit = view.getByRole("button", { name: "Exit full screen", exact: true });
    const prompt = arena.getByRole("group", { name: "Manager decision" });
    const timer = prompt.getByRole("progressbar");
    await expect(timer).toHaveAttribute("aria-valuetext", /paused/);
    const remaining = await timer.getAttribute("value");
    const score = await dial.textContent();
    const unchanged = async () => {
      await expect(dial).toBeInViewport({ ratio: 1 });
      await expect(dial).toHaveText(score!);
      await expect(timer).toHaveAttribute("value", remaining!);
      await expect(button("Press high")).toBeVisible();
      await expect(button("Next play")).toBeDisabled();
      const controls = (await view.boundingBox())!;
      const decision = (await prompt.boundingBox())!;
      expect(
        decision.x + decision.width <= controls.x ||
          controls.x + controls.width <= decision.x ||
          controls.y + controls.height <= decision.y ||
          decision.y + decision.height <= controls.y,
      ).toBe(true);
    };

    await expect(full).toBeInViewport({ ratio: 1 });
    await expect(arena.getByRole("toolbar").getByRole("group", { name: "View" })).toHaveCount(0);
    const pip = await page.evaluate(
      () =>
        document.pictureInPictureEnabled &&
        typeof HTMLVideoElement.prototype.requestPictureInPicture === "function" &&
        typeof HTMLCanvasElement.prototype.captureStream === "function" &&
        !("webkitSetPresentationMode" in HTMLVideoElement.prototype),
    );
    if (pip) {
      await expect(pop).toHaveAttribute("aria-pressed", "false");
      await pop.press("Tab");
      await expect(full).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(pop).toBeFocused();
      if (hasTouch) await pop.tap();
      else await page.keyboard.press("Enter");
      await expect(pop).toHaveAttribute("aria-pressed", "true");
      await expect
        .poll(() => inspectPopout(page))
        .toEqual({
          muted: true,
          inline: true,
          rink: true,
          size: [640, 360],
          teams: [true, true],
          period: true,
          decision: true,
          clock: true,
        });
      const before = await rinkPixels(page);
      const rink = arena.locator("canvas").first();
      await page.keyboard.press("c");
      await expect(rink).toHaveAccessibleName("Rink · Wide");
      await page.keyboard.press("c");
      await expect(rink).toHaveAccessibleName("Rink · Overhead");
      await expect
        .poll(
          async () => {
            const after = await rinkPixels(page);
            return (
              after.reduce((sum, value, i) => sum + Math.abs(value - before[i]), 0) / after.length
            );
          },
          { message: "The paused pop-out follows the switch to the overhead camera" },
        )
        .toBeGreaterThan(8);
      // Closing the browser window itself must reset the in-game control.
      await page.evaluate(() => document.exitPictureInPicture());
      await expect(pop).toHaveAttribute("aria-pressed", "false");
      await unchanged();
    } else await expect(pop).toHaveCount(0);

    // The same pending decision moves to the top right in landscape.
    if (hasTouch) await page.setViewportSize({ width: 844, height: 390 });
    await full.press("Enter");
    await expect(exit).toBeFocused();
    await expect(arena).toBeInViewport({ ratio: 1 });
    await unchanged();
    await exit.press("Space");
    await expect(full).toBeFocused();
    await unchanged();
    await prompt.getByRole("button", { name: "Keep current" }).press("Enter");
    await expect(prompt).toHaveCount(0);
    await expect(button("Resume")).toBeVisible();
  },
);
