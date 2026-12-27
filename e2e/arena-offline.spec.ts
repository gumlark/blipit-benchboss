import { expect, test } from "@playwright/test";

test(
  "the first arena download survives an offline reload and a lost graphics context",
  { tag: "@accessibility" },
  async ({ page, context }) => {
    test.setTimeout(240000);
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const enter = (name: string) => button(name).press("Enter");
    const drop = button("Drop the puck");
    const download = button("Download 3D for offline play");
    const arena = page.locator(".arena canvas");
    const clock = page.locator(".bug-clock b");
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: "reduce" });

    // Discard the browser's HTTP cache so it cannot hide a missing module.
    // Keep the user's first document open through installation and download.
    const network = await context.newCDPSession(page);
    await network.send("Network.enable");
    await network.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.goto("/exhibition/new");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await expect(drop).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    if (await button("More pages and settings").isVisible()) await enter("More pages and settings");
    await enter("Settings");
    await download.press("Enter");
    const saved = page.getByText("Arena saved for offline play.", { exact: true });
    await expect(saved).toBeVisible({ timeout: 60000 });
    await expect(saved).toHaveRole("status");
    await expect(download).toBeFocused();
    await enter("Close");

    await context.setOffline(true);
    await page.reload();
    await expect(drop).toBeVisible();
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await page.getByLabel("Game seed").fill("winter0");
    await enter("Drop the puck");
    await enter("Pause");
    const time = await page.locator(".time b").innerText();
    await enter("3D");
    await expect(arena).toHaveAttribute("data-shot", /.+/, { timeout: 60000 });
    await expect(clock).toHaveText(time);

    const lost = await arena.evaluate((el) => {
      const gl = (el as HTMLCanvasElement).getContext("webgl2");
      const ext = gl?.getExtension("WEBGL_lose_context");
      ext?.loseContext();
      return !!ext;
    });
    expect(lost).toBe(true);
    await expect(page.getByText(/3D lost its graphics connection/)).toHaveRole("status");
    await expect(page.locator(".rink")).toBeVisible();
    await expect(page.locator(".time b")).toHaveText(time);
    await expect(button("Resume")).toBeEnabled();
    await enter("3D");
    await expect(arena).toHaveAttribute("data-shot", /.+/, { timeout: 60000 });
    await expect(clock).toHaveText(time);
    await enter("Resume");
    await expect(clock).not.toHaveText(time);
    await expect(arena).toBeVisible();
    await enter("Pause");
    await enter("Classic");
    await enter("Broadcast settings");
    await enter("Remove offline arena");
    await expect(page.getByText("Arena removed.", { exact: true })).toBeVisible();
    await expect(download).toBeFocused();
    expect(errors).toEqual([]);
  },
);
