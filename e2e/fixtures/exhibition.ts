import type { Page } from "@playwright/test";

// Shared recorded input, not a replacement for testing actual game startup.
export async function chooseWinterSeed(page: Page) {
  await page.getByLabel("Game seed").fill("winter0");
}
