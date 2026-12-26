import { test, expect } from "@playwright/test";
test("find rules, manage help, return, open credits and contact", async ({ page }) => {
  await page.goto("/help");
  const main = page.getByRole("main");
  const search = main.getByRole("searchbox", { name: "Search help" });
  await search.fill("tag up");
  await main.getByRole("button", { name: /Rules and whistles/ }).click();
  await expect(page).toHaveURL(/\/help\/rules\/?$/);
  await expect(main.getByRole("heading", { name: "Offside" })).toBeVisible();
  await main.getByRole("button", { name: "All topics" }).click();
  await search.fill("no such help subject");
  await expect(main.getByRole("status")).toContainText("No topics");
  await search.clear();
  await main.getByRole("button", { name: /Read the rink/ }).click();
  await expect(main.getByRole("img", { name: /Overhead rink/ })).toBeVisible();
  await main.getByRole("button", { name: "← Back" }).click();
  await expect(search).toBeVisible();
  await main.getByRole("button", { name: /Credits/ }).click();
  await expect(main.getByRole("link", { name: "Rocketbox license" })).toHaveAttribute(
    "href",
    "/people/LICENSE-rocketbox.txt",
  );
  await page.goto("/contact");
  await expect(main.getByRole("link", { name: /Email me/ })).toHaveAttribute(
    "href",
    /^mailto:hello@gumlark\.com\?subject=BlipIt%20Hockey%20Dynasty/,
  );
  await expect(main.getByRole("heading", { name: /Report a bug/ })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
});
