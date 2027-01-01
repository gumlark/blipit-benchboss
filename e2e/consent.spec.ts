import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";

import { shipping } from "../integrations/usage/build";

type VisitWindow = Window & {
  blipitReport?: {
    canRecord(): boolean;
    canSend(): boolean;
    browserProfileId?(): string | undefined;
  };
};
const review = process.env.BENCH_REVIEW_ARTIFACT === "1";
const site = "https://benchboss.blipit.net";
const assets = resolve(review ? "test-results/usage-review" : "dist");
const types: Record<string, string> = {
  js: "application/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  webmanifest: "application/manifest+json",
  html: "text/html",
  woff2: "font/woff2",
  jpg: "image/jpeg",
  json: "application/json",
};
test.use({ serviceWorkers: "block" });
async function intercept(context: BrowserContext, automated = false) {
  const events: string[] = [];
  const calls: string[] = [];
  const unexpected: string[] = [];
  let pending: Promise<void> | undefined;
  let release: (() => void) | undefined;
  const holdLease = () => {
    pending = new Promise<void>((resolve) => {
      release = resolve;
    });
  };
  const resumeLease = () => {
    release?.();
    pending = undefined;
  };
  const collect = (body: Buffer) => {
    const decoded = body[0] === 31 && body[1] === 139 ? gunzipSync(body) : body;
    const raw = decoded.toString();
    const json = raw.startsWith("eyJ") ? Buffer.from(raw, "base64").toString() : raw;
    const payload = JSON.parse(json);
    for (const event of payload.batch ?? [payload]) events.push(JSON.stringify(event));
  };
  // Chromium can omit a Blob body from an intercepted beacon. Collect its exact
  // bytes before dispatch. The network route below still covers fetch and XHR.
  await context.exposeFunction("receiveBeacon", (url: string, bytes: number[]) => {
    if (new URL(url, site).origin !== "https://e.gumlark.com") {
      unexpected.push(url);
      return;
    }
    collect(Buffer.from(bytes));
  });
  await context.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (
      [site, "https://staging.benchboss.blipit.net", "https://review.vercel.app"].includes(u.origin)
    ) {
      if (u.pathname.includes("/insights/")) {
        calls.push("web");
        return route.fulfill({ contentType: "application/javascript", body: "/* intercepted */" });
      }
      const file = resolve(assets, req.isNavigationRequest() ? "index.html" : "." + u.pathname);
      if (!file.startsWith(assets + sep)) return route.abort();
      try {
        return await route.fulfill({
          body: readFileSync(file),
          contentType: types[file.split(".").pop()!] ?? "application/octet-stream",
        });
      } catch {
        return route.abort();
      }
    }
    const headers = {
      "access-control-allow-origin": site,
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "X-Blipit-Intent, Content-Type",
      "access-control-allow-methods": "POST, GET, OPTIONS",
    };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (u.origin === "https://profiles.blipit.net") {
      calls.push(u.pathname);
      if (req.method() !== "POST" || req.headers()["x-blipit-intent"] !== "1") return route.abort();
      if (u.pathname === "/api/withdraw") return route.fulfill({ status: 204, headers });
      if (u.pathname !== "/api/lease") return route.abort();
      const cookies = await context.cookies(site);
      const value = (key: string) =>
        decodeURIComponent(cookies.find((c) => c.name === key)?.value ?? "");
      const player = JSON.parse(value("blipit_player") || "{}");
      const binding = createHash("sha256").update(value("blipit_id")).digest("hex");
      await pending;
      return route.fulfill({
        headers,
        json: { checkedAt: Date.now() - 1000, expiresAt: player.at + 365 * 86400000, binding },
      });
    }
    if (u.origin === "https://e.gumlark.com") {
      if (u.pathname.endsWith("/config"))
        return route.fulfill({ headers, json: { sessionRecording: { endpoint: "/s/" } } });
      const body = req.postDataBuffer();
      if (body) collect(body);
      return route.fulfill({ headers, json: { status: 1 } });
    }
    unexpected.push(u.origin);
    return route.abort();
  });
  // Simulate the supported client only after all networking is intercepted.
  await context.addInitScript((human) => {
    navigator.sendBeacon = (url, body) => {
      const sink = window as unknown as {
        receiveBeacon: (url: string, bytes: number[]) => Promise<void>;
      };
      void new Response(body)
        .arrayBuffer()
        .then((buffer) => sink.receiveBeacon(String(url), Array.from(new Uint8Array(buffer))));
      return true;
    };
    if (human) {
      Object.defineProperty(navigator, "webdriver", { value: false });
      Object.defineProperty(navigator, "userAgentData", { value: undefined });
      Object.defineProperty(navigator, "userAgent", {
        value: "Mozilla/5.0 Chrome/140.0 Safari/537.36",
      });
    }
    localStorage.setItem("blipit:gameCounts", JSON.stringify({ answer: "yes", at: Date.now() }));
  }, !automated);
  return { events, calls, unexpected, holdLease, resumeLease };
}
// A held HTTP request exercises initial admission. For a renewal we need
// headers to arrive first, then a route change while the receipt is being read.
async function holdRenewal(page: Page) {
  const release = await page.evaluateHandle(() => {
    const { promise: body, resolve: resume } = Promise.withResolvers<void>();
    const { promise: reading, resolve: started } = Promise.withResolvers<void>();
    const read = Response.prototype.json;
    Response.prototype.json = async function (this: Response) {
      if (this.url === "https://profiles.blipit.net/api/lease") {
        Response.prototype.json = read;
        started();
        await body;
      }
      return read.call(this);
    };
    window.dispatchEvent(new Event("focus"));
    return reading.then(() => resume);
  });
  return () => release.evaluate((resume) => resume());
}

async function webFilter(page: Page) {
  return page.evaluate(() => {
    type Filter = (event: { type: string; url: string }) => unknown;
    const queue = (window as unknown as { vaq?: [string, Filter][] }).vaq;
    const filter = queue?.find(([name]) => name === "beforeSend")?.[1];
    if (!filter) return;
    return [
      filter({
        type: "pageview",
        url: location.origin + "/teams/private-name/edit?seed=private-seed",
      }),
      filter({ type: "pageview", url: "https://other.invalid/teams" }),
      filter({ type: "event", url: location.href }),
    ];
  });
}
const question = (page: Page) => page.getByTestId("recording-question").filter({ visible: true });
async function settings(page: Page) {
  const header = page.getByRole("banner");
  const more = header.getByRole("button", { name: "More pages and settings" });
  const target = header.getByRole("button", { name: "Settings", exact: true });
  // On reload the game opens storage before mounting the responsive header.
  await expect(more.or(target).first()).toBeVisible();
  if (!(await target.isVisible())) await more.click();
  await target.press("Enter");
  const change = header.getByRole("button", { name: /Recording: / });
  await change.press("Enter");
  return change;
}
if (!shipping.enabled && !review) {
  test(
    "disabled shipping build omits the question and all reporting",
    { tag: "@accessibility" },
    async ({ page, context }) => {
      const { events, calls, unexpected } = await intercept(context);
      await page.goto(site);
      await expect(
        page.getByRole("button", { name: "New Exhibition Game", exact: true }),
      ).toBeVisible();
      await expect(question(page)).toHaveCount(0);
      expect(await page.evaluate(() => typeof (window as VisitWindow).blipitReport)).toBe(
        "undefined",
      );
      expect(events).toEqual([]);
      expect(calls).toEqual([]);
      expect(unexpected).toEqual([]);
    },
  );
} else {
  test(
    "count before OK, mask opt-in replay, revoke and keep every request local",
    { tag: "@accessibility" },
    async ({ page, context }, info) => {
      const { events, calls, unexpected } = await intercept(context);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(site);
      const banner = question(page);
      await expect(banner).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: "test-results/consent-" + info.project.name + ".jpg",
        quality: 80,
      });
      await expect.poll(() => events.join(" ")).toContain("$pageview");
      await expect
        .poll(() => webFilter(page))
        .toEqual([{ type: "pageview", url: site + "/teams/:team/edit" }, null, null]);
      expect(events.join(" ")).not.toContain("$snapshot");
      expect((await context.cookies()).some((c) => c.name === "blipit_id")).toBe(false);
      await page.evaluate(() => {
        const label = document.createElement("span");
        label.textContent = "private-name";
        label.title = "private-attribute";
        document.body.append(label);
      });
      const footer = page.getByRole("contentinfo");
      await footer.evaluate((el) => el.scrollIntoView({ block: "end" }));
      expect(
        (await footer.boundingBox())!.y + (await footer.boundingBox())!.height,
      ).toBeLessThanOrEqual((await banner.boundingBox())!.y);
      await banner.locator("[data-answer=yes]").press("Enter");
      await expect(banner).toHaveCount(0);
      await expect.poll(() => calls).toContain("/api/lease");
      await expect
        .poll(() => page.evaluate(() => (window as VisitWindow).blipitReport?.canRecord?.()))
        .toBe(true);
      await page.getByRole("button", { name: "New Exhibition Game", exact: true }).click();
      await page.locator("#game-seed").fill("private-seed");
      await expect.poll(() => events.join(" ")).toContain("/exhibition/new");
      const snapshots = () =>
        events.map((payload) => JSON.parse(payload)).filter((event) => event.event === "$snapshot");
      await expect.poll(() => snapshots().length).toBeGreaterThan(0);
      for (const { properties } of snapshots()) {
        expect(properties.$current_url).toBe(site + "/");
        expect(properties.$snapshot_data.length).toBeGreaterThan(0);
        expect(JSON.stringify(properties.$snapshot_data)).not.toMatch(
          /private-name|private-attribute|private-seed|exhibition|\.css/,
        );
      }
      const playerId = await page.evaluate(() =>
        (window as VisitWindow).blipitReport?.browserProfileId?.(),
      );
      expect(playerId).toBeTruthy();
      expect(events.join(" ")).toContain(playerId!);
      // A private editor address must stay templated even with an admitted profile.
      await page.goto(site + "/teams/private-name/edit?seed=private-seed");
      await expect
        .poll(() =>
          events.some((payload) => {
            const event = JSON.parse(payload);
            return (
              event.event === "$pageview" &&
              event.properties.$current_url === site + "/teams/:team/edit" &&
              event.properties.distinct_id === playerId
            );
          }),
        )
        .toBe(true);
      expect(events.join(" ")).not.toMatch(/private-name|private-attribute|private-seed/);
      await page.goto(site + "/exhibition/new");
      await expect
        .poll(() => page.evaluate(() => (window as VisitWindow).blipitReport?.browserProfileId?.()))
        .toBe(playerId);
      await expect(banner).toHaveCount(0);
      await expect.poll(() => webFilter(page)).toBeDefined();
      const change = await settings(page);
      await banner.locator("[data-answer=off]").press("Enter");
      await expect(change).toBeFocused();
      await expect.poll(() => calls).toContain("/api/withdraw");
      await expect
        .poll(() => page.evaluate(() => (window as VisitWindow).blipitReport?.canSend()))
        .toBe(false);
      expect(await webFilter(page)).toEqual([null, null, null]);
      const before = events.length;
      await page.reload();
      await expect(page.getByRole("banner")).toBeVisible();
      await page
        .getByRole("banner")
        .getByRole("link", { name: /Hockey Home/ })
        .click();
      await expect(
        page.getByRole("button", { name: "New Exhibition Game", exact: true }),
      ).toBeVisible();
      expect(events.length).toBe(before);
      expect(events.join(" ")).not.toMatch(/private-name|private-attribute|private-seed/);
      expect(unexpected).toEqual([]);
    },
  );
  test(
    "Close and No keep anonymous visits, Settings allows changes",
    { tag: "@accessibility" },
    async ({ page, context }) => {
      const { events } = await intercept(context);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(site);
      const banner = question(page);
      await expect(banner).toBeVisible();
      await page.setViewportSize({ width: 320, height: 720 });
      await page.addStyleTag({ content: "html{font-size:200% !important}" });
      await banner.locator("[aria-controls]").press("Enter");
      expect(await banner.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      const scan = await new AxeBuilder({ page })
        .include(".blipit-consent")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
      await banner.getByRole("button", { name: "Close", exact: true }).press("Enter");
      await expect(page.getByRole("main")).toBeFocused();
      const change = await settings(page);
      await banner.getByRole("button", { name: "No thanks" }).press("Enter");
      await expect(change).toBeFocused();
      await page.goto(site + "/teams/private-name/edit?seed=private-seed");
      await expect.poll(() => events.join(" ")).toContain("/teams/:team/edit");
      expect(events.join(" ")).not.toMatch(/private-name|private-seed|\$snapshot/);
      expect((await context.cookies()).some((c) => c.name === "blipit_id")).toBe(false);
    },
  );
  for (const [label, origin] of [
    ["automation", site],
    ["unrecognized path", site + "/unknown/private-name"],
    ["staging", "https://staging.benchboss.blipit.net"],
    ["preview", "https://review.vercel.app"],
    ["off", site + "/?count=off"],
    ["DNT", site],
    ["GPC", site],
  ] as const) {
    test("exclude " + label, async ({ page, context }) => {
      const { events, calls } = await intercept(context, label === "automation");
      if (label === "DNT" || label === "GPC")
        await page.addInitScript(
          (dnt) =>
            Object.defineProperty(navigator, dnt ? "doNotTrack" : "globalPrivacyControl", {
              value: dnt ? "1" : true,
            }),
          label === "DNT",
        );
      await page.goto(origin);
      await expect(
        page.getByRole("button", { name: "New Exhibition Game", exact: true }),
      ).toBeVisible();
      await expect(question(page)).toHaveCount(0);
      expect(events).toEqual([]);
      expect(calls).toEqual([]);
    });
  }
  test("shared withdrawal stops reporting in an open tab", async ({ page, context }) => {
    const { events } = await intercept(context);
    await page.goto(site);
    await expect.poll(() => events.join(" ")).toContain("$pageview");
    await context.addCookies([
      {
        domain: ".blipit.net",
        path: "/",
        secure: true,
        name: "blipit_player",
        value: encodeURIComponent(JSON.stringify({ a: "off" })),
      },
    ]);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect
      .poll(() => page.evaluate(() => (window as VisitWindow).blipitReport?.canSend()))
      .toBe(false);
    const before = events.length;
    await page.getByRole("button", { name: "New Exhibition Game", exact: true }).click();
    await expect(page.locator("#game-seed")).toBeVisible();
    expect(events.length).toBe(before);
  });
  test("withdraw on offline launch and deliver only withdrawal after reconnect", async ({
    page,
    context,
  }) => {
    const { events, calls } = await intercept(context);
    await page.goto(site);
    await expect
      .poll(() => events.some((payload) => JSON.parse(payload).event === "$pageview"))
      .toBe(true);
    await question(page).locator("[data-answer=yes]").click();
    await expect(question(page)).toHaveCount(0);
    await expect
      .poll(() => page.evaluate(() => (window as VisitWindow).blipitReport?.canRecord()))
      .toBe(true);
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "onLine", { value: false, configurable: true }),
    );
    await page.reload();
    const change = await settings(page);
    calls.length = 0;
    events.length = 0;
    await question(page).locator("[data-answer=off]").press("Enter");
    await expect(change).toBeFocused();
    expect(calls).toEqual([]);
    expect(events).toEqual([]);
    await page.evaluate(() => {
      Object.defineProperty(navigator, "onLine", { value: true });
      window.dispatchEvent(new Event("online"));
    });
    await expect.poll(() => calls).toEqual(["/api/withdraw"]);
    expect(events).toEqual([]);
    expect(await page.evaluate(() => (window as VisitWindow).blipitReport?.canSend())).toBe(false);
  });

  for (const [label, renewal, withdraw] of [
    ["send one landing view after a delayed lease", false, false],
    ["discard a pending landing view on withdrawal", false, true],
    ["send one pageview after lease renewal", true, false],
    ["discard the pageview on withdrawal during lease renewal", true, true],
  ] as const) {
    test(label, renewal ? { tag: "@accessibility" } : {}, async ({ page, context }) => {
      const { events, calls, unexpected, holdLease, resumeLease } = await intercept(context);
      await page.goto(site);
      await expect
        .poll(() => events.some((payload) => JSON.parse(payload).event === "$pageview"))
        .toBe(true);
      await question(page).locator("[data-answer=yes]").click();
      await expect(question(page)).toHaveCount(0);
      await expect
        .poll(() => page.evaluate(() => (window as VisitWindow).blipitReport?.canRecord()))
        .toBe(true);
      calls.length = 0;
      if (!renewal) holdLease();
      const resume = renewal ? await holdRenewal(page) : resumeLease;
      const landingViews = () =>
        events.filter(
          (payload) =>
            JSON.parse(payload).event === "$pageview" &&
            payload.includes("/exhibition/new") &&
            !payload.includes("$pageleave") &&
            !payload.includes("$snapshot"),
        );
      try {
        if (renewal) {
          await page.getByRole("button", { name: "New Exhibition Game", exact: true }).click();
        } else {
          await page.goto(site + "/exhibition/new");
        }
        await expect(page.locator("#game-seed")).toBeVisible();
        await expect.poll(() => calls).toContain("/api/lease");
        expect(landingViews()).toHaveLength(0);
        if (withdraw) {
          await settings(page);
          await question(page).locator("[data-answer=off]").press("Enter");
        }
      } finally {
        await resume();
      }
      if (withdraw) {
        await expect.poll(() => calls).toContain("/api/withdraw");
        expect(await page.evaluate(() => (window as VisitWindow).blipitReport?.canSend())).toBe(
          false,
        );
      } else {
        await expect
          .poll(() => page.evaluate(() => (window as VisitWindow).blipitReport?.canRecord()))
          .toBe(true);
        await expect.poll(landingViews).toHaveLength(1);
      }
      await page
        .getByRole("banner")
        .getByRole("link", { name: /Hockey Home/ })
        .click();
      await expect(
        page.getByRole("button", { name: "New Exhibition Game", exact: true }),
      ).toBeVisible();
      expect(landingViews()).toHaveLength(withdraw ? 0 : 1);
      expect(unexpected).toEqual([]);
    });
  }
}
