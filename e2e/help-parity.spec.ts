import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function checkLayout(page: Page, screen: string) {
  await page.evaluate(() => document.fonts.ready);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect
    .soft(
      violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
      screen,
    )
    .toEqual([]);
  expect
    .soft(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      screen + " horizontal overflow",
    )
    .toBeLessThanOrEqual(1);
}

test(
  "search the article text by keyboard, focus the reader and return from a narrow deep link",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/help");
    const main = page.getByRole("main");
    const search = main.getByRole("searchbox", { name: "Search help" });
    const topic = main.getByRole("link", { name: /Read the rink/ });
    const heading = main.getByRole("heading", { level: 1, name: "Read the rink" });
    const rink = main.getByRole("img", { name: /Overhead rink/ });
    const all = main.getByRole("link", { name: "All topics", exact: true });

    await search.pressSequentially("zzzzzz");
    await expect(main.getByRole("status")).toContainText("No results");
    await search.press("ControlOrMeta+a");
    // This phrase appears in the article body, not its title or summary.
    await search.pressSequentially("blue paint");
    await expect(topic).toHaveAttribute("href", /^\/help\/hockey-basics\/?$/);
    await search.press("Tab");
    await expect(topic).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/help\/hockey-basics\/?$/);
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    await expect(rink).toBeVisible();
    await checkLayout(page, "Reader");

    await main.getByRole("link", { name: "When the horn sounds" }).press("Enter");
    const target = main.getByRole("heading", { name: "When the horn sounds" });
    await expect(page).toHaveURL(/#when-the-horn-sounds$/);
    await expect(target).toBeFocused();
    await page.reload();
    await expect(target).toBeFocused();
    await expect(target).toBeInViewport();

    // A cold bookmark has no directory state to return to.
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto("/help/hockey-basics");
    await expect(heading).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await expect(rink).toBeVisible();
    await checkLayout(page, "320px reader at double text size");
    if (hasTouch) await all.tap();
    else await all.press("Enter");
    await expect(page).toHaveURL(/\/help\/?$/);
    await expect(search).toBeVisible();
    await expect(topic).toBeVisible();
    await checkLayout(page, "320px directory at double text size");

    const logo = page.getByRole("link", { name: "BlipIt Bench Boss Hockey Home" });
    await expect(logo).toHaveAttribute("href", "/");
    if (hasTouch) await logo.tap();
    else await logo.press("Enter");
    await expect(page).toHaveURL(new URL("/", page.url()).href);
    await expect(page.getByRole("button", { name: "New Exhibition Game" })).toBeVisible();
  },
);
