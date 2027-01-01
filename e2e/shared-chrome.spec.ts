import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function scanChrome(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready);
  const { violations } = await new AxeBuilder({ page })
    .include("header")
    .include("footer")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map(({ id, nodes }) => [id, nodes.map(({ target }) => target)]),
    label,
  ).toEqual([]);
  const clipped = await page.evaluate(() => {
    const problems: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) problems.push("page overflow");
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("header, footer"))) {
      if (el.scrollWidth > el.clientWidth + 1) problems.push(el.tagName);
      for (const target of Array.from(el.querySelectorAll<HTMLElement>("a, button"))) {
        const box = target.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        if (box.x < -1 || box.right > innerWidth + 1 || box.height < 44 || box.width < 44)
          problems.push(target.getAttribute("aria-label") || target.innerText);
      }
    }
    return problems;
  });
  expect(clipped, label).toEqual([]);
}

test(
  "shared navigation keeps active links, skip access, menu focus and readable controls",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const header = page.getByRole("banner");
    const home = header.getByRole("link", { name: /BlipIt Bench Boss Hockey Home/i });
    const teams = header.getByRole("link", { name: "Teams", exact: true });
    const more = header.getByRole("button", { name: "More pages and settings" });
    const settings = header.getByRole("button", { name: "Settings", exact: true });
    await expect(home).toHaveAttribute("aria-current", "page");
    await expect(teams).toHaveAttribute("href", "/teams");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await expect(home).toHaveAccessibleName("BlipIt Bench Boss Hockey Home · Beta");
    const badge = home.getByText("Beta", { exact: true });
    await expect(badge).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("main")).toContainText("Bench Boss Hockey is in beta.");
    await scanChrome(page, "Home");

    // A modifier should leave native link handling intact. Cancel only at the
    // window boundary so the test doesn't open a second browser tab.
    expect(
      await teams.evaluate((link) => {
        let native = false;
        window.addEventListener(
          "click",
          (event) => {
            native = !event.defaultPrevented;
            event.preventDefault();
          },
          { once: true },
        );
        link.dispatchEvent(
          new MouseEvent("click", { ctrlKey: true, bubbles: true, cancelable: true }),
        );
        return native;
      }),
    ).toBe(true);
    await teams.press("Enter");
    await expect(page).toHaveURL(/\/teams$/);
    await expect(teams).toHaveAttribute("aria-current", "page");
    await expect(home).not.toHaveAttribute("aria-current");
    await home.press("Enter");
    await expect(home).toHaveAttribute("aria-current", "page");

    await page.setViewportSize({ width: 320, height: 720 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await more.press("Enter");
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(badge).toBeInViewport({ ratio: 1 });
    await scanChrome(page, "320px with double text and menu expanded");
    await page.keyboard.press("Tab");
    await expect(header.getByRole("link", { name: "Saves" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await more.press("Enter");
    await settings.press("Enter");
    await expect(header.getByRole("region", { name: "Settings" })).toBeVisible();
    await header.getByRole("slider", { name: "Music volume" }).focus();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
  },
);
