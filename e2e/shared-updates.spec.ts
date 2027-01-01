import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// A second production build would be needed to install another worker in CI.
// Substitute only the waiting worker. Registration, IndexedDB and navigation
// still use the browser, with no test-only flags in the application.
async function offer(page: Page, metadata = true) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/release-notes.json?*", (route) =>
    route.fulfill({
      json: [
        {
          version: "8.3.2",
          notes: ["New goalie controls", "Updated league setup", "Rink lighting"],
        },
      ],
    }),
  );
  await page.route("**/version.json?*", (route) =>
    metadata ? route.fulfill({ json: { version: "8.3.2", sha: "a".repeat(40) } }) : route.abort(),
  );
  // Let the actual first install finish. A new worker can only wait behind
  // a worker which is already active.
  await page.addInitScript(() => localStorage.setItem("ice:offline-broadcast", "false"));
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.addInitScript(() => {
    if (sessionStorage.getItem("updated")) return;
    const worker = Object.assign(new EventTarget(), {
      state: "installed",
      postMessage(message: string) {
        if (message !== "activate") throw Error("Unexpected update message");
        sessionStorage.setItem("updated", location.pathname);
        worker.state = "activated";
        worker.dispatchEvent(new Event("statechange"));
      },
    });
    Object.defineProperty(ServiceWorkerRegistration.prototype, "waiting", { get: () => worker });
  });
}

test.describe("Update safety", { tag: "@accessibility" }, () => {
  test("Later, coaching decisions, explicit update and resume of the current game", async ({
    page,
  }) => {
    await offer(page);
    await page.goto("/exhibition/new");
    const notice = page.getByRole("region", { name: "Update", exact: true });
    const open = page.getByRole("button", { name: "Update", exact: true });
    const install = notice.getByRole("button", { name: "Update now" });
    await expect(notice).toContainText("Version 8.3.2 is ready");
    await expect(notice.getByText("New goalie controls")).toBeVisible();
    await expect(notice.getByText("Rink lighting")).toHaveCount(0);
    await expect(notice.getByRole("link", { name: /all changes/i })).toHaveAttribute(
      "href",
      "https://github.com/gumlark/blipit-benchboss/releases/tag/v8.3.2",
    );
    const { violations } = await new AxeBuilder({ page })
      .include('[data-testid="update-banner"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations).toEqual([]);
    await notice.getByRole("button", { name: "Later" }).press("Enter");
    await expect(open).toBeFocused();
    await open.press("Enter");
    await expect(install).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await page.reload();
    await expect(open).toBeVisible();
    await expect(notice).toHaveCount(0);
    await page.getByLabel("Game seed").fill("winter0");
    await page.getByRole("radio", { name: /^Away \(/ }).check();
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await page.getByRole("button", { name: "Drop the puck" }).click();
    const pending = page.getByRole("group", { name: "Manager decision" });
    await expect(pending).toBeVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(open).toHaveCount(0);
    await expect(notice).toHaveCount(0);
    await pending.getByRole("button", { name: "Keep current" }).press("Enter");
    await open.press("Enter");
    await expect(notice).toContainText("save this game");
    const id = await page.evaluate(() => sessionStorage.getItem("ice:current"));
    expect(id).toBeTruthy();
    await Promise.all([page.waitForEvent("load"), install.press("Enter")]);
    await expect(page.locator(".bug")).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem("updated"))).toBe("/game");
    expect(await page.evaluate(() => sessionStorage.getItem("ice:current"))).toBe(id);
    await expect(pending).toHaveCount(0);
    await expect(notice).toHaveCount(0);
  });

  test("missing version metadata still allows postponing an installed update", async ({ page }) => {
    await offer(page, false);
    await page.goto("/exhibition/new");
    const notice = page.getByRole("region", { name: "Update", exact: true });
    await expect(notice).toContainText("A new version is ready");
    await expect(notice).not.toContainText("8.3.2");
    await notice.getByRole("button", { name: "Later" }).click();
    await expect(page.getByRole("button", { name: "Update", exact: true })).toBeFocused();
    expect(await page.evaluate(() => sessionStorage.getItem("updated"))).toBeNull();
  });
});
