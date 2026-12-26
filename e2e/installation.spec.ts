import { expect, test } from "@playwright/test";

// Exercise the release hostname against the production bundle without sending
// any requests to the deployed site, its authentication service or real saves.
test.describe("Installed app identity", () => {
  test.use({ serviceWorkers: "block" });
  test(
    "staging keeps the existing app ID, identifies itself and isolates progress",
    { tag: "@accessibility" },
    async ({ page, baseURL, context }) => {
      const stage = "https://staging.dynasty.blipit.net";
      const prod = "https://dynasty.blipit.net";
      await context.route("**/*", async (route) => {
        const u = new URL(route.request().url());
        if (![stage, prod].includes(u.origin)) return route.abort();
        const r = await page.request.get(new URL(u.pathname + u.search, baseURL).href, {
          maxRedirects: 0,
        });
        await route.fulfill({ response: r });
      });
      for (const host of [prod, stage]) {
        const testing = host === stage;
        await page.goto(host + "/");
        const app = page.locator("link[rel=manifest]");
        await expect(app).toHaveCount(1);
        await expect(app).toHaveAttribute("crossorigin", "use-credentials");
        const tile = await page.evaluate(async () => {
          const href = document.querySelector<HTMLLinkElement>("link[rel=manifest]")!.href;
          return (await fetch(href)).json();
        });
        expect(tile).toMatchObject({
          start_url: "/",
          scope: "/",
          id: "/",
          display: "standalone",
          name: "BlipIt Hockey Dynasty" + (testing ? " · Staging" : ""),
          short_name: testing ? "Dynasty Staging" : "Hockey Dynasty",
        });
        for (const size of [192, 512])
          expect(tile.icons).toContainEqual(
            expect.objectContaining({
              sizes: size + "x" + size,
              src: "/images/" + (testing ? "staging" : "icon") + "-" + size + ".png",
            }),
          );
        expect(await page.evaluate(() => localStorage.getItem("install-test"))).toBeNull();
        await page.evaluate(() => localStorage.setItem("install-test", "this install"));
        for (const path of ["/", "/help", "/recover.html"]) {
          if (path !== "/") await page.goto(host + path);
          if (path === "/help") await expect(page).toHaveTitle(/How to Play/);
          await expect(page).toHaveTitle(
            testing ? /^Staging · / : /^(?!.*Staging).*Hockey Dynasty/,
          );
          await expect(page.getByRole("complementary", { name: "Environment" })).toHaveCount(
            testing ? 1 : 0,
          );
          if (testing) {
            await expect(page.locator("meta[name='apple-mobile-web-app-title']")).toHaveAttribute(
              "content",
              "Dynasty Staging",
            );
            await expect(page.locator(".staging-label")).toBeVisible();
          }
        }
      }
    },
  );
});

test("installed shell reopens Help and recovery offline including the launch tile", async ({
  page,
  context,
}) => {
  await page.goto("/help");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(page).toHaveTitle(/How to Play/);
  await context.setOffline(true);
  await page.goto("/recover.html");
  await expect(page).toHaveTitle(/Backups/);
  const ready = await page.evaluate(async () => {
    const r = await fetch("/staging.webmanifest");
    const m = await r.json();
    const images = await Promise.all(
      m.icons.map(async ({ src }: { src: string }) => (await fetch(src)).ok),
    );
    return images.every(Boolean);
  });
  expect(ready).toBe(true);
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Hockey Dynasty Home/ })).toBeVisible();
});
