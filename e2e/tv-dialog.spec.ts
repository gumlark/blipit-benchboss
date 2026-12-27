import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test(
  "Save game owns Escape and touch while the TV drawer stays open underneath",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    test.setTimeout(120000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("winter0");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await expect(page.locator(".bug .time b")).toHaveText(/^19:/);
    await button("Pause").press("Enter");
    await button("3D").press("Enter");
    await expect(page.locator(".arena canvas")).toHaveAttribute("data-shot", /.+/, {
      timeout: 60000,
    });
    const bar = page.getByRole("toolbar", { name: "Broadcast controls" });
    const more = bar.getByRole("button", { name: "More", exact: true });
    const panel = page.getByRole("region", { name: "More", exact: true });
    await more.press("Enter");
    await expect(panel.getByRole("button", { name: "Close more" })).toBeFocused();

    // Shift+Tab reaches the game header without the outside pointer press
    // that normally dismisses More. Its own Save menu item is a different action.
    const save = page.locator('button[aria-label="Save game"]');
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Shift+Tab");
      if (await save.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(save).toBeFocused();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Save game" });
    const close = dialog.getByRole("button", { name: "Close", exact: true });
    await expect(close).toBeFocused();
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])).toEqual(
      [],
    );
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(save).toBeFocused();
    await expect(panel).toBeVisible();

    await page.keyboard.press("Enter");
    await expect(close).toBeVisible();
    if (hasTouch) await close.tap();
    else await close.click();
    await expect(dialog).toBeHidden();
    await expect(save).toBeFocused();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(more).toBeFocused();
    await expect(bar.getByRole("button", { name: "Resume" })).toBeEnabled();
  },
);
