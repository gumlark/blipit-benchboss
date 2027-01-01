import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true }).first();

async function scan(page: Page, screen: string) {
  await page.evaluate(() => document.fonts.ready);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  if (violations.length) {
    await test.info().attach(screen + ".json", {
      body: JSON.stringify(violations, null, 2),
      contentType: "application/json",
    });
  }
  expect
    .soft(
      violations.map((v) => [
        v.id,
        v.nodes.length,
        ...v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
      ]),
      screen,
    )
    .toEqual([]);
  expect
    .soft(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      screen + " page overflow",
    )
    .toBeLessThanOrEqual(1);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});
test.describe.configure({ timeout: 150000 });
test.describe("Accessibility", { tag: "@accessibility" }, () => {
  test("home, keyboard settings and team creation", async ({ page: p }) => {
    await p.goto("/");
    await expect(button(p, "Start a League")).toBeVisible();
    await scan(p, "home");
    const more = button(p, "More pages and settings");
    const compact = await more.isVisible();
    if (compact) await more.click();
    const settings = button(p, "Settings");
    await settings.focus();
    await p.keyboard.press("Enter");
    const panel = p.getByRole("banner").getByRole("region", { name: "Settings" });
    await expect(panel).toBeVisible();
    await scan(p, "settings");
    await p.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect.soft(compact ? more : settings).toBeFocused({ timeout: 1800 });
    await p.goto("/teams");
    await expect(button(p, "Create new team")).toBeVisible();
    await scan(p, "clubs");
    await button(p, "Create new team").click();
    await expect(button(p, "Next")).toBeVisible();
    await scan(p, "new-club");
  });
  test("league setup, division editing, review and standings", async ({ page: p }) => {
    await p.goto("/leagues/new");
    await button(p, "16 teams").click();
    await scan(p, "setup");
    await button(p, "Next").click();
    await expect(p.getByText("Advanced options", { exact: true })).toBeVisible();
    await expect(p.getByLabel("Master seed", { exact: true })).toBeHidden();
    await scan(p, "teams");
    await button(p, "Next").click();
    await expect(p.getByRole("region", { name: "Division assignment" })).toBeVisible();
    await scan(p, "alignment");
    await button(p, "Next").click();
    await expect(button(p, "Create League")).toBeVisible();
    await scan(p, "review");
    await button(p, "Create League").click();
    await expect(p.locator(".season-standings").first()).toBeVisible();
    await scan(p, "standings");
    await p.locator(".season-standings tbody button").first().click();
    await expect(p.getByRole("heading", { name: "Skating" })).toBeVisible();
    await scan(p, "team report");
    await p.locator("main table tbody button").first().click();
    await expect(button(p, "Career stats")).toBeVisible();
    await scan(p, "player");
  });
  test("exhibition, game controls, bench and radio", async ({ page: p }) => {
    await p.goto("/exhibition/new");
    await expect(button(p, "Drop the puck")).toBeVisible();
    await scan(p, "exhibition");
    const radio = (name: string) => p.getByRole("radio", { name, exact: true });
    await radio("Watch only").press("ArrowRight");
    await expect(p.getByRole("radio", { name: /^Away \(/ })).toBeChecked();
    await p.keyboard.press("Tab");
    await expect(radio("3D")).toBeFocused();
    await expect(radio("3D")).toBeChecked();
    await radio("3D").press("ArrowLeft");
    await expect(radio("Classic")).toBeChecked();
    await radio("Classic").press("ArrowRight");
    await expect(radio("3D")).toBeChecked();
    await expect(button(p, "Download 3D for offline play")).toHaveAttribute("type", "button");
    await scan(p, "exhibition offline controls");
    if (p.viewportSize()!.width <= 680) {
      const swap = button(p, "Swap home and away");
      await expect(swap).toBeInViewport({ ratio: 1 });
      const header = await p.getByRole("banner").boundingBox();
      expect((await swap.boundingBox())!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    }
    await radio("Radio").check();
    await expect(button(p, "Download 3D for offline play")).toHaveCount(0);
    await expect(p.getByLabel("Announcers")).toHaveValue("Radio");
    await expect(p.getByRole("heading", { name: "Offline broadcast" })).toBeVisible();
    await p.getByLabel("Announcers").selectOption("Off");
    await expect(p.getByRole("heading", { name: "Offline broadcast" })).toHaveCount(0);
    await radio("Classic").check();
    await expect(p.getByRole("radio", { name: /^Away \(/ })).toBeChecked();
    await button(p, "Drop the puck").click();
    await button(p, "Press high").click();
    await button(p, "Pause").click();
    await scan(p, "classic");
    await p
      .getByRole("button", { name: / bench$/ })
      .first()
      .click();
    await expect(p.getByRole("dialog")).toBeVisible();
    await scan(p, "bench");
    await button(p, "Close").click();
    await button(p, "Radio").click();
    await expect(p.getByText("Ice Radio")).toBeVisible();
    await scan(p, "radio");
  });
});
