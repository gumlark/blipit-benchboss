import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const slider = (page: Page, name: string) => page.getByRole("slider", { name, exact: true });
const lineup = (page: Page) => page.locator(".club-open");
const identities = (page: Page) =>
  lineup(page).evaluateAll((rows) => rows.map((e) => e.getAttribute("data-person")));

test.use({ trace: { mode: "retain-on-failure", screenshots: false } });
test.beforeEach(async ({ page }) => {
  test.setTimeout(180000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/teams/new");
  await field(page, "Team name").fill("Polar Night");
  await field(page, "City (optional)").fill("Everest");
});

test("a saved automatic crest survives rename until reset, and TV uses the edited identity", async ({
  page,
}) => {
  const click = (name: string) => button(page, name).click();
  await field(page, "Short name").fill("PNX");
  await click("Make the whole team for me");
  await click("Save team");
  await click("Open Everest Polar Night");
  await field(page, "Team name").fill("Victory Wave");
  await expect(field(page, "Short name")).toHaveValue("PNX");
  await click("Next");
  await tab(page, "Crest").click();
  await expect(button(page, "Moon")).toHaveAttribute("aria-pressed", "true");
  await click("Use the crest from the name");
  await expect(button(page, "Wave")).toHaveAttribute("aria-pressed", "true");
  await tab(page, "Colors").click();
  await field(page, "Main color").fill("#422480");
  await field(page, "Accent color").fill("#f3b933");
  await tab(page, "Jersey").click();
  await field(page, "Home uniform").fill("#35ef74");
  await field(page, "Road uniform").fill("#fb24bf");
  await click("Save team");
  await expect(button(page, "Open Everest Victory Wave")).toBeVisible();
  await page.goto("/exhibition/new");
  const picker = (name: string) => page.getByRole("combobox", { name, exact: true });
  await picker("Away club").selectOption({ label: "Stonehaven Summit" });
  await picker("Home club").selectOption({ label: "Everest Victory Wave" });
  await picker("How do you want to watch?").selectOption("3D");
  await picker("Announcers").selectOption("Off");
  await click("Drop the puck");
  await expect(page.locator(".arena canvas[data-shot]")).toBeVisible({ timeout: 60000 });
  if (await button(page, "Skip intro").isVisible()) await click("Skip intro");
  const score = page.locator(".tv-team").filter({ hasText: "PNX" });
  await expect(score).toHaveCSS("background-color", "rgb(66, 36, 128)");
  await expect(score.locator("svg circle")).toHaveAttribute("stroke", "#f3b933");
});

test("partial fill undo keeps players, and correcting goalie ratings keeps customized pads", async ({
  page,
}) => {
  const click = (name: string) => button(page, name).click();
  await click("Next");
  await click("Next");
  for (const name of ["Oak Briar", "Elm Cedar"]) {
    await click("Add player");
    await field(page, "Player name").fill(name);
    await click("Done");
  }
  const before = await identities(page);
  await click("Fill them for me");
  await expect(lineup(page)).toHaveCount(23);
  const filled = await identities(page);
  expect(filled.slice(0, 2)).toEqual(before);
  await click("Undo");
  await expect(lineup(page)).toHaveCount(2);
  expect(await identities(page)).toEqual(before);
  await expect(lineup(page).nth(1)).toContainText("Elm Cedar");
  await click("Redo");
  await expect(lineup(page)).toHaveCount(23);
  expect(await identities(page)).toEqual(filled);

  await lineup(page).nth(18).click();
  const keeper = await field(page, "Player name").inputValue();
  await tab(page, "Gear").click();
  await expect(field(page, "Helmet visor")).toHaveCount(0);
  await field(page, "Mask color").fill("#099788");
  await click("Pads");
  await field(page, "Pads color").fill("#8948ae");
  await tab(page, "Ratings").click();
  const ratings = ["reflexes", "awareness", "passing", "skating"];
  for (const name of ratings) await slider(page, name).press("End");
  const report = page.locator(".club-cost");
  await expect(report).toContainText("Goalie ratings");
  await expect(report).toContainText("384 / 320 points");
  await expect(report).toContainText("Reduce the main ratings by 64 to save.");
  await click("Done");
  await click("Save team");
  await click(keeper + " exceeds the rating budget or cap.");
  await expect(tab(page, "Ratings")).toHaveAttribute("aria-selected", "true");
  await slider(page, "passing").press("Home");
  await expect(report).toContainText("289 / 320 points");
  await click("Done");
  await click("Save team");
  await click("Open Everest Polar Night");
  await click("Review 23 players");
  await lineup(page).nth(18).click();
  await tab(page, "Ratings").click();
  for (const name of ratings) await expect(slider(page, name)).toBeDisabled();
  await expect(slider(page, "passing")).toHaveValue("1");
  await expect(slider(page, "stamina")).toBeEnabled();
  await tab(page, "Gear").click();
  await expect(field(page, "Mask color")).toHaveValue("#099788");
  await click("Pads");
  await expect(field(page, "Pads color")).toHaveValue("#8948ae");
});

test(
  "the editor clears the pinned header after scrolling, rotation and text enlargement",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    await button(page, "Make the whole team for me").click();
    await button(page, "Review 23 players").click();
    await lineup(page).nth(18).click();
    await tab(page, "Ratings").press("Space");
    for (const [width, height] of hasTouch
      ? [
          [390, 844],
          [844, 390],
        ]
      : [
          [1360, 900],
          [667, 375],
        ]) {
      await page.setViewportSize({ width, height });
      for (const scale of [100, 200]) {
        await page.evaluate((size) => {
          document.documentElement.style.fontSize = size + "%";
        }, scale);
        await slider(page, "skating").press("End");
        await expect
          .poll(() =>
            page.evaluate(() => {
              const preview = document.querySelector<HTMLElement>(".club-view")!;
              const header = document.querySelector(".sports-header")!.getBoundingClientRect();
              const bottom = document.querySelector(".club-actions")!.getBoundingClientRect();
              const box = preview.getBoundingClientRect();
              const fits =
                getComputedStyle(preview).position !== "sticky" ||
                (box.top >= header.bottom - 1 && box.bottom <= bottom.top + 1);
              return fits && document.documentElement.scrollWidth <= innerWidth + 1;
            }),
          )
          .toBe(true);
        const covered = await page.evaluate(() => {
          const missed: string[] = [];
          const controls = document.querySelectorAll<HTMLElement>(
            ".club-workspace :is(button, input, summary, canvas), .club-actions button",
          );
          for (const element of Array.from(controls)) {
            if (
              element.matches(":disabled") ||
              !element.checkVisibility() ||
              !element.getClientRects().length
            )
              continue;
            element.focus();
            const r = element.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            if (!element.contains(hit) || document.activeElement !== element)
              missed.push(element.getAttribute("aria-label") || element.innerText);
          }
          return missed;
        });
        expect(covered, width + "px at " + scale + "% text").toEqual([]);
      }
    }
  },
);
