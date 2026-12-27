import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const help = (page: Page) =>
  page.getByRole("banner").getByRole("link", { name: "Help", exact: true });
const reader = (page: Page) => page.getByRole("dialog", { name: "How to Play", exact: true });
const identity = (page: Page) =>
  page.evaluate(() => ({
    url: location.href,
    id: sessionStorage.getItem("ice:current"),
    history: history.length,
  }));

async function start(page: Page, managed = false) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/exhibition/new");
  await page.getByLabel("Game seed").fill("winter0");
  if (managed) await page.getByRole("radio", { name: /^Away \(/ }).check();
  await page.getByRole("radio", { name: "Classic", exact: true }).check();
  await button(page, "Drop the puck").click();
  await expect(page).toHaveURL(/\/game$/);
  const game = await identity(page);
  expect(game.id).toBeTruthy();
  return game;
}

test.describe("Help during a game", { tag: "@accessibility" }, () => {
  test("reading holds live play, Escape restores focus, and a manual pause survives", async ({
    page,
    hasTouch,
  }) => {
    const game = await start(page);
    const clock = page.locator(".bug .time b");
    await expect(clock).toHaveText(/^19:/);
    const opener = help(page);
    await opener.press("Enter");
    const dialog = reader(page);
    const close = dialog.getByRole("button", { name: "Close", exact: true });
    await expect(close).toBeVisible();
    const frozen = await clock.innerText();
    const search = dialog.getByRole("searchbox", { name: "Search help" });
    await search.fill("blue paint");
    const topic = dialog.getByRole("link", { name: /Read the rink/ });
    await topic.press("Enter");
    await expect(dialog.getByRole("heading", { name: "Read the rink" })).toBeVisible();
    await expect(dialog.getByRole("img", { name: /Overhead rink/ })).toBeVisible();
    await dialog.getByRole("link", { name: "When the horn sounds" }).press("Enter");
    await expect(dialog.getByRole("heading", { name: "When the horn sounds" })).toBeFocused();
    expect(await identity(page)).toEqual(game);
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("n");
    await page.keyboard.press("k");
    // Observe more than one full second of a previously running period.
    await page.waitForTimeout(1250);
    await expect(clock).toHaveText(frozen);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])])).toEqual(
      [],
    );
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const all = dialog
      .getByRole("link", { name: /All topics/ })
      .or(dialog.getByRole("button", { name: /All topics/ }));
    await all.press("Enter");
    await expect(search).toHaveValue("blue paint");
    await expect(topic).toBeVisible();
    await close.focus();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
    await expect(button(page, "Pause")).toBeEnabled();
    await expect(clock).not.toHaveText(frozen);
    await expect(page.getByText("Seed winter0", { exact: true })).toBeVisible();
    expect(await identity(page)).toEqual(game);

    await button(page, "Pause").click();
    await expect(button(page, "Resume")).toBeVisible();
    const stopped = await clock.innerText();
    if (hasTouch) await opener.tap();
    else await opener.press("Enter");
    await expect(dialog).toBeVisible();
    if (hasTouch) await close.tap();
    else await close.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(button(page, "Resume")).toBeEnabled();
    await expect(clock).toHaveText(stopped);
    expect(await identity(page)).toEqual(game);
  });

  test("a manager can read help without losing time or answering a decision", async ({ page }) => {
    const game = await start(page, true);
    const decision = page.getByRole("group", { name: "Manager decision" });
    await expect(decision.getByRole("button", { name: "Press high" })).toBeVisible();
    await help(page).press("Enter");
    await expect(reader(page)).toBeVisible();
    // The native dialog makes the live controls inert, but their timer remains mounted.
    const timer = page.locator('progress[aria-label="Decision countdown until auto-skip"]');
    await expect(timer).toHaveAttribute("aria-valuetext", /paused/);
    const left = await timer.getAttribute("value");
    expect(Number(left)).toBeGreaterThan(0);
    await page.waitForTimeout(1250);
    await expect(timer).toHaveAttribute("value", left!);
    await page.keyboard.press("Escape");
    await expect(reader(page)).toBeHidden();
    await expect(help(page)).toBeFocused();
    await expect(decision).toContainText("Opening strategy");
    await decision.getByRole("button", { name: "Press high" }).press("Enter");
    await expect(decision).toBeHidden();
    await expect(page.locator(".bug .time b")).toHaveText(/^19:/);
    expect(await identity(page)).toEqual(game);
  });
});
