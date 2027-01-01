import { test, expect } from "./fixtures/runtime";
test(
  "a missing recording leaves Classic installed and the broadcast can resume or be removed",
  { tag: "@accessibility" },
  async ({ page, context }) => {
    test.setTimeout(120000);
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const hit = (name: string) => button(name).press("Enter");
    const open = async () => {
      if (await button("More pages and settings").isVisible()) await hit("More pages and settings");
      await hit("Settings");
    };
    const ready = page.getByText("Broadcast saved for offline play.", { exact: true });
    let attempt = 0;
    let release = () => {};
    const blocked = new Promise<void>((r) => {
      release = r;
    });
    const files: string[] = [];
    await page.route("**/voices/*.mp3?save=*", async (route) => {
      const url = route.request().url();
      files.push(url);
      if (files.length === 2 || (files.length > 2 && files[1] === url)) {
        if (++attempt === 1) return route.fulfill({ status: 503, body: "Unavailable" });
        if (attempt === 2) {
          await blocked;
          return route.abort().catch(() => {});
        }
      }
      return route.continue();
    });
    await page.goto("/exhibition/new");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await expect(button("Drop the puck")).toBeVisible();
    await open();
    await expect(
      page.getByText("Download interrupted. Reconnect and retry.", { exact: true }),
    ).toHaveRole("status");
    await expect
      .poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).active))
      .toBe(true);
    await hit("Retry download");
    await expect.poll(() => attempt).toBe(2);
    await hit("Stop download");
    await expect(button("Resume download")).toBeEnabled();
    release();
    await hit("Resume download");
    await expect(ready).toHaveRole("status", { timeout: 30000 });
    expect(files.filter((url) => url === files[0])).toHaveLength(1);
    await context.setOffline(true);
    await page.reload();
    await expect(button("Drop the puck")).toBeEnabled();
    await open();
    await expect(ready).toBeVisible();
    await hit("Remove broadcast");
    await expect(button("Download broadcast")).toBeVisible();
    await hit("Close");
    await hit("Drop the puck");
    await expect(page.locator(".rink")).toBeVisible();
    await context.setOffline(false);
  },
);
