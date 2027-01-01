import { expect, test } from "@playwright/test";
test("Legends-style studio footer supports ordinary links, updates and offline reports", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  const link = (name: string | RegExp) => footer.getByRole("link", { name });
  await expect(link("A Gumlark game")).toHaveAttribute("href", /^https:\/\/gumlark\.com\//);
  await expect(link("Report a bug or idea")).toHaveAttribute(
    "href",
    /blipit-benchboss\/issues\/new$/,
  );
  await expect(footer.getByRole("link")).toHaveCount(6);
  const size = await footer
    .getByRole("link")
    .evaluateAll((links) => links.map((node) => node.getBoundingClientRect().height));
  expect(Math.min(...size)).toBeGreaterThanOrEqual(44);
  await link(/^Version /).click();
  await expect(page).toHaveURL(/help\/whats-new$/);
  await link("How to Play").click();
  await expect(page.getByLabel("Search help")).toBeVisible();
  await link("Credits").click();
  await expect(page).toHaveURL(/credits$/);
  await context.setOffline(true);
  await link("Report a bug or idea").click();
  await expect(page).toHaveURL(/contact$/);
  await expect(page.getByRole("link", { name: "hello@gumlark.com" })).toHaveAttribute(
    "href",
    /^mailto:hello@gumlark.com/,
  );
  const main = page.getByRole("main");
  await expect(main.getByText(/You appear to be offline/)).toBeVisible();
  const report = main.getByRole("link", { name: "Something is broken" });
  await expect(report).toHaveCount(0);
  await context.setOffline(false);
  await expect(report).toBeVisible();
});
