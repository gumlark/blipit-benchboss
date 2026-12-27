import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test(
  "the shared seat map keeps the rink's named views and binoculars below the controls",
  { tag: "@accessibility" },
  async ({ page }) => {
    test.setTimeout(180000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const press = (name: string) => button(name).press("Enter");
    await page.getByLabel("Game seed").fill("seat-focus");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await press("Drop the puck");
    await press("Pause");
    await press("3D");
    const rink = page.locator(".arena canvas");
    await expect(rink).toHaveAccessibleName("Rink · Director", { timeout: 60000 });
    const more = page
      .getByRole("toolbar", { name: "Broadcast controls" })
      .getByRole("button", { name: "More", exact: true });
    await more.press("Enter");
    await press("Choose a seat");
    const picker = page.getByTestId("seat-picker");
    await expect(picker).toHaveClass(/blipit-seats/);
    await expect(picker.getByRole("slider")).toHaveCount(2);
    await expect(picker.getByRole("option")).toHaveCount(9);
    const favorites = picker.getByRole("group", { name: "Good seats" });
    await expect(favorites.getByRole("button")).toHaveCount(6);
    await expect(button("Close seat map")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button("Center ice")).toBeFocused();
    for (const [label, shot] of [
      ["Corner", "Seat · corner"],
      ["Behind goal", "Seat · goal"],
      ["Center ice", "Seat · center"],
    ]) {
      await press(label);
      await expect(rink).toHaveAttribute("data-shot", shot);
      await expect(button(label)).toBeFocused();
      await expect(favorites.getByRole("button", { pressed: true })).toHaveText(label);
    }
    const row = picker.getByRole("slider", { name: "Row, front to back" });
    await row.press("ArrowRight");
    await expect(row).toHaveAttribute("aria-valuetext", "Row 4 of 14");
    await expect(rink).toHaveAttribute("data-shot", "Seat A · center · row 4");
    await expect(row).toBeFocused();
    const scan = await new AxeBuilder({ page })
      .include(".blipit-seats")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();

    await rink.press("=");
    await rink.press("=");
    const lens = page.getByTestId("binoculars");
    await expect(lens).toBeVisible();
    await expect(lens).toHaveAttribute("aria-hidden", "true");
    await expect(lens).toHaveCSS("pointer-events", "none");
    expect(await lens.boundingBox()).toEqual(await rink.boundingBox());
    await press("Change seat");
    await expect(picker).toBeVisible();
    await expect(lens).toBeVisible();
    expect(await lens.boundingBox()).toEqual(await rink.boundingBox());
    const largerText = await page.addStyleTag({
      content: ":root { font-size: 200% !important }",
    });
    expect(await picker.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await press("By the glass");
    await expect(rink).toHaveAttribute("data-shot", "Seat A · center · row 1");
    await expect(lens).toHaveCount(0);
    await largerText.evaluate((el) => el.parentNode?.removeChild(el));
    await page.keyboard.press("Escape");
    await press("Return to Director");
    await expect(more).toBeFocused();
    await expect(rink).toHaveAccessibleName("Rink · Director");
    await expect(button("Resume")).toBeVisible();
  },
);
