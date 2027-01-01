import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });

async function saveAs(page: Page, name: string) {
  await button(page, "Save game").press("Enter");
  const dialog = page.getByRole("dialog", { name: "Save game" });
  const field = dialog.getByRole("textbox", { name: "Save name" });
  await field.fill(name);
  await field.press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Saved on this device.", { exact: true })).toBeVisible();
}

test(
  "a game left open during restore still saves to its original library",
  { tag: "@accessibility" },
  async ({ page, context }) => {
    const original = await context.newPage();
    await original.emulateMedia({ reducedMotion: "reduce" });
    await original.goto("/exhibition/new");
    await original.getByLabel("Game seed").fill("restore-two-tabs");
    await original.getByRole("radio", { name: "Classic", exact: true }).check();
    await button(original, "Drop the puck").click();
    await button(original, "Pause").click();
    await saveAs(original, "Before restore");

    await page.goto("/saves");
    await expect(heading(page, "Before restore")).toBeVisible();
    await page.getByRole("link", { name: "Back up or restore" }).click();
    await button(page, "Prepare backup").click();
    const ready = page.waitForEvent("download");
    await page.getByRole("link", { name: "Download backup" }).click();
    const file = await ready;
    await page.getByLabel("Open a Bench Boss backup (.blipit)").setInputFiles({
      name: file.suggestedFilename(),
      mimeType: "application/octet-stream",
      buffer: await readFile(await file.path()),
    });
    await button(page, "Use this copy").click();
    await expect(heading(page, "Before restore")).toBeVisible();
    await expect(original.getByRole("alert")).toContainText(
      "Another tab switched libraries. This tab still saves to its previous library.",
    );

    // Stay in the original document. Reloading it would switch to the copy.
    await saveAs(original, "Old tab edit");
    await button(original, "Save game").press("Enter");
    await button(original, "Load saved game").click();
    await expect(heading(original, "Old tab edit")).toBeVisible();
    await page.reload();
    await expect(heading(page, "Before restore")).toBeVisible();
    await expect(heading(page, "Old tab edit")).toHaveCount(0);
    await expect(button(page, "Resume")).toHaveCount(1);
  },
);

test(
  "the recovery page can prepare a backup offline after installation",
  { tag: "@accessibility" },
  async ({ page, context }) => {
    // Only the installed service worker should be able to supply the page.
    const network = await context.newCDPSession(page);
    await network.send("Network.enable");
    await network.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.goto("/saves");
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.getByRole("link", { name: "Back up or restore" }).click();
    await expect(heading(page, "Back up or restore")).toBeVisible();
    await context.setOffline(true);
    try {
      await page.reload();
      await expect(heading(page, "Back up or restore")).toBeVisible();
      expect(await page.evaluate(() => navigator.onLine)).toBe(false);
      await button(page, "Prepare backup").press("Enter");
      await expect(page.getByRole("link", { name: "Download backup" })).toBeFocused();
    } finally {
      await context.setOffline(false);
    }
  },
);
