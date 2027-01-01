import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

async function fits(page: Page, label: string) {
  expect
    .soft(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      label + " page overflow",
    )
    .toBeLessThanOrEqual(1);
}

// axe cannot tell when a sticky preview, tab strip or action bar covers the focused control.
async function focusPanel(page: Page, label: string) {
  await page.getByRole("tab", { selected: true }).press("Tab");
  const covered = await page.getByRole("tabpanel").evaluate((panel) => {
    const missing: string[] = [];
    for (const el of Array.from(
      panel.querySelectorAll<HTMLElement>("button,input,select,summary,a[href]"),
    )) {
      if (el.matches(":disabled") || !el.checkVisibility() || !el.getClientRects().length) continue;
      el.focus();
      const box = el.getBoundingClientRect();
      const center = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      if (!el.contains(center) || document.activeElement !== el)
        missing.push(el.getAttribute("aria-label") || el.innerText || el.tagName);
    }
    return missing;
  });
  expect.soft(covered, label + " covered focused controls").toEqual([]);
}

async function audit(page: Page, label: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await fits(page, label);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  if (violations.length) {
    await test.info().attach(label + ".json", {
      body: JSON.stringify(violations, null, 2),
      contentType: "application/json",
    });
  }
  expect
    .soft(
      violations.map((v) => [v.id, v.nodes.length, v.nodes[0].target, v.nodes[0].failureSummary]),
      label,
    )
    .toEqual([]);
}

async function selectTab(page: Page, current: string, next: string, key = "ArrowRight") {
  await tab(page, current).press(key);
  await expect(tab(page, next)).toBeFocused();
  await expect(tab(page, next)).toHaveCSS("outline-style", "solid");
  await expect(tab(page, next)).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: next, exact: true })).toBeVisible();
}

test.describe("Editor accessibility", { tag: "@accessibility" }, () => {
  test.describe.configure({ timeout: 150000 });
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/teams/new");
    await page.getByLabel("Team name", { exact: true }).fill("Cedar Owls");
    await page.getByLabel("City (optional)").fill("Fernwood");
    await button(page, "Make the whole team for me").click();
  });
  test("appearance, lineup and unit selection stay keyboard accessible after saving", async ({
    page,
    hasTouch,
  }) => {
    await button(page, "Next").press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await tab(page, "Colors").press("Shift+End");
    await expect(tab(page, "Colors")).toBeFocused();
    const violet = page.getByRole("radio", { name: "Main color Violet #8948ae" });
    await violet.check();
    await violet.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Main color Burgundy #8b1642" })).toBeChecked();
    await button(page, "Undo").press("Enter");
    await expect(violet).toBeChecked();
    await page.getByRole("radio", { name: "Accent color Violet #8948ae" }).check();
    await expect(page.getByRole("status").filter({ hasText: /hard to tell apart/ })).toBeVisible();
    await audit(page, "colors");
    await selectTab(page, "Colors", "Jersey");
    await button(page, "Front Number").press("Space");
    await expect(button(page, "Front Number")).toHaveAttribute("aria-pressed", "true");
    await audit(page, "jersey");
    await selectTab(page, "Jersey", "Logo", "End");
    await button(page, "Pine").press("Space");
    await audit(page, "crest");
    await button(page, "Next").press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await audit(page, "lineup");
    if (hasTouch) {
      await button(page, "Jump to team actions").press("Enter");
      await expect(button(page, "Cancel")).toBeFocused();
      await expect(button(page, "Save team")).toBeInViewport();
      await expect(page.locator(".club-actions")).toHaveCSS("position", "static");
    }
    const looks = button(page, "New looks");
    await looks.press("Enter");
    await expect(page.getByRole("dialog")).toHaveAccessibleName("New looks for many");
    await audit(page, "bulk-change");
    await page.keyboard.press("Escape");
    await expect(looks).toBeFocused();
    await selectTab(page, "Lineup", "Special units");
    await page.getByLabel("Starting goalie").selectOption("19");
    await audit(page, "units");
    await button(page, "Save team").click();
    const saved = button(page, "Open Fernwood Cedar Owls");
    await expect(saved).toBeVisible();
    await audit(page, "club-index");
    await saved.press("Enter");
    await button(page, "Review 23 players").press("Space");
    await page.locator(".club-open").nth(18).press("Space");
    await expect(page.getByRole("radiogroup", { name: "Catches" })).toBeVisible();
    await selectTab(page, "Info", "Ratings", "End");
    await expect(page.getByRole("slider", { name: "reflexes" })).toBeDisabled();
    await audit(page, "saved-goalie");
  });
  test("player details, face, body, gear and ratings support screen readers and focus return", async ({
    page,
  }) => {
    await button(page, "Review 23 players").click();
    const person = page.locator(".club-open").first();
    await person.press("Enter");
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    const shoots = page.getByRole("radiogroup", { name: "Shoots" });
    const hand = shoots.getByRole("radio", { checked: true });
    const before = await hand.inputValue();
    await hand.press("ArrowRight");
    await expect(hand).not.toHaveValue(before);
    await expect(tab(page, "Info")).toHaveAccessibleDescription("Changed");
    await button(page, "Undo").press("Enter");
    await expect(hand).toHaveValue(before);
    await expect(tab(page, "Info")).toHaveAccessibleDescription("");
    await page.getByLabel("Player name").fill("Lou North");
    await expect(tab(page, "Info")).toHaveAccessibleDescription("Changed");
    await audit(page, "identity");
    await selectTab(page, "Info", "Face");
    await expect(page.getByRole("button", { name: /^Face \d+\./ })).toHaveCount(30);
    const worn = page.locator(".club-worn").first();
    const badge = await worn.innerText();
    await expect(worn.locator("..")).toHaveAccessibleName(new RegExp(badge + " "));
    await page.getByRole("button", { name: /^Face 30\./ }).press("Enter");
    await audit(page, "face");
    await focusPanel(page, "faces");
    await selectTab(page, "Face", "Body");
    const muscle = page.getByRole("slider", { name: "Muscle" });
    await muscle.press("End");
    await expect(muscle).toHaveAttribute("aria-valuetext", "Muscular");
    await audit(page, "body");
    await selectTab(page, "Body", "Gear");
    await button(page, "Gloves").click();
    const visor = page.getByRole("switch", { name: "Helmet visor" });
    const initialVisor = await visor.isChecked();
    await visor.press("Space");
    await expect(visor).toBeChecked({ checked: !initialVisor });
    const gold = page.getByRole("radio", { name: "Gloves color Gold #f3b933" });
    await gold.press("Space");
    await expect(gold).toBeChecked();
    await audit(page, "equipment");
    await focusPanel(page, "equipment");
    const copy = button(page, "Copy gear");
    await copy.press("Enter");
    await expect(page.getByRole("dialog")).toHaveAccessibleName(/Copy Lou North/);
    await audit(page, "gear-copy");
    await page.keyboard.press("Escape");
    await expect(copy).toBeFocused();
    await selectTab(page, "Gear", "Ratings");
    await page.getByText("What do ratings do?").press("Enter");
    await expect(page.getByRole("link", { name: /Team and skill guide/ })).toBeVisible();
    await expect(page.getByRole("progressbar", { name: "Main rating points spent" })).toBeVisible();
    await audit(page, "ratings");
    await focusPanel(page, "ratings");
    await button(page, "Done").press("Enter");
    await expect(person).toBeFocused();
    await expect(person).toHaveAccessibleName(/Lou North/);
    await page.setViewportSize({ width: 320, height: 680 });
    await fits(page, "320px lineup");
    await person.press("Enter");
    await fits(page, "320px player");
    await tab(page, "Gear").click();
    await fits(page, "320px equipment");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await fits(page, "200% text equipment");
    await focusPanel(page, "large text equipment");
    await tab(page, "Body").press("Enter");
    await muscle.press("End");
    await expect(button(page, "Increase Height")).toBeInViewport({ ratio: 1 });
    await audit(page, "200% text body");
    await focusPanel(page, "large text body");
    await tab(page, "Ratings").click();
    await fits(page, "200% text ratings");
    await focusPanel(page, "large text ratings");
  });
});
