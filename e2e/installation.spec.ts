import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Exercise the release hostname against the production bundle without sending
// any requests to the deployed site, its authentication service or real saves.
test.describe("Installed app identity", () => {
  test.use({ serviceWorkers: "block" });
  test(
    "a protected staging app can request sign-in without reopening the game",
    { tag: "@accessibility" },
    async ({ page, baseURL, context }) => {
      const stage = "https://staging.benchboss.blipit.net";
      const prod = "https://benchboss.blipit.net";
      const preview = "https://review.vercel.app";
      let status = 503;
      let probes = 0;
      await context.route("**/*", async (route) => {
        const u = new URL(route.request().url());
        if (![stage, prod, preview].includes(u.origin)) return route.abort();
        if (u.pathname === "/version.json") {
          probes++;
          return route.fulfill({
            status,
            headers: status === 302 ? { location: "/login" } : {},
            body: "{}",
          });
        }
        const response = await page.request.get(new URL(u.pathname + u.search, baseURL).href, {
          maxRedirects: 0,
        });
        await route.fulfill({ response });
      });
      const link = page.getByRole("link", { name: "Sign in for updates (new tab)" });
      const environment = page.getByRole("complementary", { name: "Environment" });
      for (const host of [prod, preview]) {
        await page.goto(host + "/recover.html");
        await expect(page.locator("link[rel=manifest]")).toHaveCount(1);
        await expect(page.locator("link[rel=manifest]")).toHaveAttribute(
          "href",
          /\/manifest\.webmanifest$/,
        );
        await expect(environment).toHaveCount(0);
        await expect(link).toHaveCount(0);
      }
      expect(probes).toBe(0);
      const unavailable = page.waitForResponse(stage + "/version.json");
      await page.goto(stage + "/recover.html");
      await (await unavailable).finished();
      await expect(environment).toHaveText("Staging · Test saves stay on this site");
      await expect(link).toHaveCount(0);
      const resume = async (next: number) => {
        status = next;
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      };
      for (const code of [401, 403, 302]) {
        await resume(code);
        await expect(link).toBeVisible();
        if (code !== 302) {
          await resume(200);
          await expect(link).toHaveCount(0);
        }
      }
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      await expect(link).toHaveAttribute("target", "_blank");
      const signIn = new URL((await link.getAttribute("href"))!, stage);
      expect(signIn.origin).toBe(stage);
      expect(signIn.pathname).toBe("/staging-sign-in.html");
      expect(signIn.searchParams.get("at")).toMatch(/^\d+$/);
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      expect(
        await page.locator(".staging-label").evaluate((el) => el.scrollWidth),
      ).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
      await page.evaluate(() => sessionStorage.setItem("ice:current", "original-game"));
      await link.focus();
      const [tab] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("Enter")]);
      await expect(tab.getByRole("heading", { name: "Return to Bench Boss Hockey" })).toBeVisible();
      expect(await tab.evaluate(() => window.opener === null)).toBe(true);
      expect(await tab.evaluate(() => sessionStorage.getItem("ice:current"))).toBeNull();
      const scan = new AxeBuilder({ page: tab });
      expect((await scan.analyze()).violations.map((v) => v.id)).toEqual([]);
      await tab.close();
      await page.bringToFront();
      await expect(page).toHaveURL(stage + "/recover.html");
      expect(await page.evaluate(() => sessionStorage.getItem("ice:current"))).toBe(
        "original-game",
      );
      const banner = new AxeBuilder({ page }).include(".staging-label");
      expect((await banner.analyze()).violations.map((v) => v.id)).toEqual([]);
      await link.focus();
      await resume(200);
      await expect(link).toHaveCount(0);
      await expect(environment).toBeFocused();
      await expect(environment).toHaveText("Staging · Test saves stay on this site");
    },
  );
  test(
    "staging keeps the existing app ID, identifies itself and isolates progress",
    { tag: "@accessibility" },
    async ({ page, baseURL, context }) => {
      const stage = "https://staging.benchboss.blipit.net";
      const prod = "https://benchboss.blipit.net";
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
          name: "BlipIt Bench Boss Hockey Beta" + (testing ? " · Staging" : ""),
          short_name: testing ? "Staging Beta · Bench Boss" : "Bench Boss Beta",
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
            testing
              ? /^Staging · .*Bench Boss Hockey Beta$/
              : /^(?!.*Staging).*Bench Boss Hockey Beta$/,
          );
          await expect(page.getByRole("complementary", { name: "Environment" })).toHaveCount(
            testing ? 1 : 0,
          );
          if (testing) {
            await expect(page.locator("meta[name='apple-mobile-web-app-title']")).toHaveAttribute(
              "content",
              "Staging Beta · Bench Boss",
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
  expect(
    await page.evaluate(async () =>
      Boolean(await caches.match("/staging-sign-in.html", { ignoreSearch: true })),
    ),
  ).toBe(false);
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
  await expect(page.getByRole("link", { name: /Bench Boss Hockey Home/ })).toBeVisible();
});
