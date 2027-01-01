import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).first();

async function open(page: Page, view: "Radio" | "3D", manageAway = false) {
  await page.goto("/exhibition/new");
  await page.getByLabel("Game seed").fill("winter0");
  if (manageAway) await page.getByRole("radio", { name: /^Away \(/ }).check();
  await page.getByRole("radio", { name: view, exact: true }).check();
  await button(page, "Drop the puck").press("Enter");
  const card = page.locator(".pregame-card");
  await expect(card).toHaveAttribute("data-chapter", "welcome");
  await expect(card.getByRole("status")).toHaveAttribute("aria-atomic", "true");
  await expect(card.getByRole("status")).toContainText("Warmup");
  await expect(button(page, "Skip intro")).toBeVisible();
  return card;
}

async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
}

test(
  "TV warmup can be paused and skipped by keyboard without advancing the clock",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const card = await open(page, "3D");
    await expect(page.locator(".arena canvas")).toHaveAttribute("data-shot", /.+/, {
      timeout: 60000,
    });
    await expect(card).toHaveAttribute("data-chapter", "goalies", { timeout: 25000 });
    await button(page, "Pause").press("Enter");
    await expect(card.locator(".opening-slate span")).toHaveCount(2);
    await expect(card.getByRole("status")).toContainText("Starting goalies");
    await expect(button(page, "Resume")).toBeEnabled();
    const skip = button(page, "Skip intro");
    await skip.focus();
    await audit(page);
    await expect(card).toHaveAttribute("data-chapter", "goalies");
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(card).toHaveCount(0);
    await expect(button(page, "Resume")).toBeFocused();
    const clock = page.locator(".bug-clock b");
    await expect(clock).toHaveText("20:00");
    await page.keyboard.press("Enter");
    await expect(clock).toHaveText(/^19:/);
    await button(page, "Classic").press("Enter");
    await expect(page.locator(".time b")).toHaveText(/^19:/);
    await button(page, "3D").press("Enter");
    await expect(clock).toHaveText(/^19:/);
    await expect(card).toHaveCount(0);
  },
);

test(
  "Radio introduces both lineups before the opening faceoff without loading the arena",
  { tag: "@accessibility" },
  async ({ page }) => {
    // Run every 200 ms production tick. fastForward would fire an interval only once.
    // Pause before opening so slow assertions and axe cannot consume the 23-beat handoff.
    const start = Date.now();
    await page.clock.install({ time: start });
    await page.clock.pauseAt(start + 60000);
    const advance = (beats: number) => page.clock.runFor(beats * 200);
    const rendering: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (/^\/(assets\/(arena|three)-|people\/)/.test(path)) rendering.push(path);
    });
    const card = await open(page, "Radio", true);
    const clock = page.locator(".time b");
    const lineup = card.locator(".opening-slate span");
    const clubs = await lineup.allTextContents();
    expect(clubs).toHaveLength(2);
    await expect(clock).toHaveText("20:00");
    await advance(40);
    await expect(card).toHaveAttribute("data-chapter", "goalies", { timeout: 25000 });
    await button(page, "Pause").press("Enter");
    await expect(lineup).toHaveCount(2);
    await expect(card.getByRole("status")).toContainText("Starting goalies");
    await button(page, "STS bench").press("Enter");
    const bench = page.getByTestId("broadcast-manager-panel");
    await bench.getByRole("tab", { name: "Lines" }).press("Enter");
    await bench.getByLabel("Forward line").selectOption("2");
    await bench.getByLabel("Defense pair").selectOption("1");
    await bench.getByLabel("Goaltender").selectOption("19");
    const backup = (
      await bench.getByLabel("Goaltender").locator("option:checked").innerText()
    ).split(" · ")[0];
    await page.keyboard.press("Escape");
    await expect(lineup.first()).toContainText(backup);
    await button(page, "Resume").press("Enter");
    for (const [index, chapter] of ["away", "home"].entries()) {
      await advance(index === 0 ? 35 : 55);
      await expect(card).toHaveAttribute("data-chapter", chapter, { timeout: 25000 });
      await expect(card.locator("strong")).toHaveText(clubs[index].trim() + " starters");
      await expect(lineup).toHaveCount(5);
      await expect(card.locator(".opening-slate small")).toHaveText(Array(5).fill(/^#\d+$/));
      await expect(clock).toHaveText("20:00");
      if (!index) {
        await expect(card.locator(".opening-slate small")).toHaveText([
          "#7",
          "#8",
          "#9",
          "#15",
          "#16",
        ]);
        // Axe schedules its own timers. Let those run while the actual Pause control
        // holds the lineup, then freeze time again before resuming the introduction.
        await button(page, "Pause").press("Enter");
        await expect(button(page, "Resume")).toBeVisible();
        await page.clock.resume();
        await audit(page);
        await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 60000);
        await expect(card).toHaveAttribute("data-chapter", "away");
        await button(page, "Resume").press("Enter");
      }
    }
    await advance(55);
    await expect(card).toHaveAttribute("data-chapter", "handoff", { timeout: 25000 });
    await expect(card.getByRole("status")).toContainText("Opening faceoff");
    await expect(clock).toHaveText("20:00");
    await advance(22);
    await expect(card).toHaveAttribute("data-chapter", "handoff");
    await advance(1);
    await expect(card).toHaveCount(0);
    await page.clock.resume();
    await button(page, "Keep current").press("Enter");
    await expect(clock).toHaveText(/^19:/);
    const unit = page.locator(".watch .grid .card").first();
    await expect(unit).toContainText("Line 3 / Pair 2");
    await expect(unit).toContainText(backup);
    await expect(page.locator(".arena canvas")).toHaveCount(0);
    expect(rendering).toEqual([]);
  },
);

test("N skips the Radio introduction and the opening faceoff starts normally", async ({ page }) => {
  const card = await open(page, "Radio");
  await button(page, "Skip intro").focus();
  await page.keyboard.press("n");
  await expect(card).toHaveCount(0);
  await expect(button(page, "Pause")).toBeFocused();
  await expect(page.locator(".time b")).toHaveText(/^19:5\d$/);
});
