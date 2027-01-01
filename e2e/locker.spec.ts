import { expect, test } from "@playwright/test";

test(
  "locker room and footer stay usable across widths",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const locker = page.getByRole("navigation", { name: "Your locker room" });
    const actions = locker.getByRole("button");
    await expect(actions).toHaveCount(4);
    const footer = page.getByRole("contentinfo");
    const links = footer.getByRole("link");
    await expect(links).toHaveCount(6);
    await expect(links.nth(0)).toHaveText("A Gumlark game");
    await expect(links.nth(1)).toContainText("Beta");
    await expect(links.nth(2)).toHaveText("Credits");
    await expect(links.nth(3)).toHaveText("Contact");
    await expect(links.nth(4)).toContainText("How to Play");
    await expect(links.nth(5)).toContainText("Report a bug or idea");
    for (const width of [1440, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width === 1440 ? 1100 : 844 });
      if (width === 320)
        await page.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
      await page.evaluate(() => document.fonts.ready);
      const rows = await actions.evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().top),
      );
      const wide = await locker.evaluate(
        (el) =>
          el.clientWidth >= 62 * parseFloat(getComputedStyle(document.documentElement).fontSize),
      );
      expect(new Set(rows).size).toBe(wide ? 1 : 4);
      if (width === 1440)
        expect(
          await footer.evaluate((el) => Math.abs(innerHeight - el.getBoundingClientRect().bottom)),
        ).toBeLessThan(2);
      for (const group of [actions, links]) {
        expect(
          await group.evaluateAll((items) =>
            items.every((el) => {
              const rect = el.getBoundingClientRect();
              return (
                rect.height >= 44 &&
                rect.left >= 0 &&
                rect.right <= innerWidth + 1 &&
                el.scrollWidth <= el.clientWidth + 1
              );
            }),
          ),
        ).toBe(true);
      }
    }
    await actions.last().focus();
    await page.keyboard.press("Tab");
    await expect(links.first()).toBeFocused();
    await expect(links.first()).toBeInViewport();
    await links.nth(4).press("Enter");
    await expect(page).toHaveURL(/\/help$/);
  },
);
