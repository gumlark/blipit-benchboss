import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("find rules, manage help, return, open credits and contact", async ({ page }) => {
  await page.goto("/help");
  const main = page.getByRole("main");
  const search = main.getByRole("searchbox", { name: "Search help" });
  await search.fill("tag up");
  await main.getByRole("link", { name: /Rules and whistles/ }).click();
  await expect(page).toHaveURL(/\/help\/rules\/?$/);
  await expect(main.getByRole("heading", { name: "Offside" })).toBeVisible();
  await main.getByRole("link", { name: "All topics" }).click();
  await expect(search).toHaveValue("tag up");
  await search.fill("no such help subject");
  await expect(main.getByRole("status")).toContainText("No results");
  await search.clear();
  await main.getByRole("link", { name: /Read the rink/ }).click();
  await expect(main.getByRole("img", { name: /Overhead rink/ })).toBeVisible();
  await main.getByRole("link", { name: "All topics" }).click();
  await expect(search).toBeVisible();
  await main.getByRole("link", { name: /Credits/ }).click();
  await expect(
    main.getByRole("link", { name: /MIT License: Rocketbox player faces/ }),
  ).toHaveAttribute("href", "/people/LICENSE-rocketbox.txt");
  await page.goto("/contact");
  await expect(main.getByRole("link", { name: "hello@gumlark.com" })).toHaveAttribute(
    "href",
    /^mailto:hello@gumlark\.com\?subject=BlipIt%20Bench%20Boss%20Hockey/,
  );
  await expect(main.getByRole("heading", { name: /Report a bug/ })).toBeVisible();
  const issue = main.getByRole("link", { name: "A play or call looks wrong" });
  await expect(issue).toHaveAttribute("target", "_blank");
  const draft = new URL((await issue.getAttribute("href"))!);
  expect(draft.origin + draft.pathname).toBe(
    "https://github.com/gumlark/blipit-benchboss/issues/new",
  );
  expect(draft.searchParams.get("body")).toContain("Game seed, period and clock");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
});

test(
  "credits, contact and release notes reflow and return to the help directory by keyboard",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/help");
    const main = page.getByRole("main");
    await expect(main.getByRole("searchbox")).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    for (const path of ["/credits", "/contact", "/help/whats-new"]) {
      await page.getByRole("contentinfo").locator(`a[href="${path}"]`).press("Enter");
      await expect(page).toHaveURL(new URL(path, page.url()).href);
      const back = main.getByRole("link", { name: "All topics" });
      await expect(back).toBeVisible();
      await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
      if (path === "/help/whats-new")
        await expect(main.getByRole("button", { name: "Replay studio intro" })).toBeVisible();
      const result = await new AxeBuilder({ page })
        .include("main")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(
        result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        path,
      ).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        path,
      ).toBeLessThanOrEqual(1);
      await back.press("Enter");
      await expect(main.getByRole("searchbox")).toBeVisible();
    }
  },
);
