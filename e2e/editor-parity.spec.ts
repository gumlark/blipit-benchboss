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

test(
  "creation flags incomplete steps and the saved editor names changes without renaming Undo",
  { tag: "@accessibility" },
  async ({ page }) => {
    const press = (name: string) => button(page, name).press("Enter");
    const undo = button(page, "Undo");
    const redo = button(page, "Redo");
    const guide = page.getByRole("navigation", { name: "Steps", exact: true });
    await expect(guide).toBeVisible();
    await expect(button(page, "Name")).toHaveAttribute("aria-current", "step");
    await expect(button(page, "Look")).toHaveText("2. Look");
    await field(page, "Short name").fill("P");
    await press("Next");
    const name = button(page, "Name");
    await expect(name).toHaveAccessibleDescription(
      "Use two or three letters for the abbreviation.",
    );
    await expect(name.locator("svg")).toBeVisible();
    await expect(undo).toHaveAccessibleDescription("the short name");
    await press("Undo");
    await expect(name.locator("svg")).toHaveCount(0);
    await expect(redo).toHaveAccessibleDescription("the short name");
    await press("Back");
    await expect(field(page, "Short name")).toHaveValue("PN");
    await press("Make the whole team for me");
    await expect(undo).toHaveAccessibleDescription("the new team");
    await expect(redo).toBeDisabled();
    await press("Save team");
    await press("Open Everest Polar Night");
    await expect(page.getByRole("navigation", { name: "Parts of the team" })).toBeVisible();
    await expect(name).toHaveAttribute("aria-current", "page");
    await expect(button(page, "Look")).toHaveText("Look");
    await expect(button(page, "Next")).toHaveCount(0);
    const city = field(page, "City (optional)");
    await city.press("End");
    await city.pressSequentially(" Park");
    await expect(undo).toHaveAccessibleDescription("the team city");
    await press("Undo");
    await expect(city).toHaveValue("Everest");
    await expect(redo).toBeFocused();
    await expect(redo).toHaveAccessibleDescription("the team city");
    await page.keyboard.press("Space");
    await expect(city).toHaveValue("Everest Park");
    await expect(undo).toBeFocused();
    await press("Players");
    await expect(button(page, "Players")).toHaveAttribute("aria-current", "page");
    await expect(lineup(page)).toHaveCount(23);
  },
);

test("a saved automatic logo survives rename until reset, and TV uses the edited identity", async ({
  page,
}) => {
  const click = (name: string) => button(page, name).click();
  await field(page, "Short name").fill("PNX");
  await click("Make the whole team for me");
  await click("Save team");
  await click("Open Everest Polar Night");
  await field(page, "Team name").fill("Victory Wave");
  await expect(field(page, "Short name")).toHaveValue("PNX");
  await click("Look");
  await tab(page, "Logo").click();
  await expect(button(page, "Moon")).toHaveAttribute("aria-pressed", "true");
  await click("Use the logo from the name");
  await expect(button(page, "Wave")).toHaveAttribute("aria-pressed", "true");
  await tab(page, "Colors").click();
  await field(page, "Main color, another color").fill("#422480");
  await field(page, "Accent color, another color").fill("#f3b933");
  await tab(page, "Jersey").click();
  await field(page, "Home uniform, another color").fill("#35ef74");
  await field(page, "Road uniform, another color").fill("#fb24bf");
  await click("Save team");
  await expect(button(page, "Open Everest Victory Wave")).toBeVisible();
  await page.goto("/exhibition/new");
  const picker = (name: string) => page.getByRole("combobox", { name, exact: true });
  await picker("Away club").selectOption({ label: "Stonehaven Summit" });
  await picker("Home club").selectOption({ label: "Everest Victory Wave" });
  await page.getByRole("radio", { name: "3D", exact: true }).check();
  await picker("Announcers").selectOption("Off");
  await click("Drop the puck");
  await expect(page.locator(".arena canvas[data-shot]")).toBeVisible({ timeout: 60000 });
  if (await button(page, "Skip intro").isVisible()) await click("Skip intro");
  const score = page.locator(".tv-team").filter({ hasText: "PNX" });
  await expect(score).toHaveCSS("background-color", "rgb(66, 36, 128)");
  await expect(score.locator("svg circle")).toHaveAttribute("stroke", "#f3b933");
});

test(
  "jersey trades and imported players survive undo and reopening",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    const press = (name: string) => button(page, name).press("Enter");
    await press("Next");
    await press("Next");
    await press("Fill them for me");
    await lineup(page).first().press("Enter");
    const number = field(page, "Number");
    await number.fill("2");
    await expect(number).toHaveAttribute("aria-invalid", "true");
    await page.getByRole("button", { name: /^Give #1 to / }).press("Enter");
    await expect(number).toBeFocused();
    await expect(number).toHaveAttribute("aria-invalid", "false");
    await press("Undo");
    await expect(number).toHaveAttribute("aria-invalid", "true");
    await press("Redo");
    await press("Next");
    await expect(number).toHaveValue("1");
    if (hasTouch)
      await page.getByRole("combobox", { name: "Jump to player", exact: true }).selectOption("18");
    else await page.locator(".club-shortlist button").nth(18).press("Enter");
    await expect(page.getByRole("radiogroup", { name: "Catches" })).toBeVisible();
    await field(page, "Player name").fill("Lou North");
    const pending = page.waitForEvent("download");
    await press("Export player");
    const download = await pending;
    await press("Done");
    const file = field(page, "Player file");
    await file.setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await expect(page.getByText(/Choose a valid Bench Boss/)).toBeVisible();
    await expect(lineup(page)).toHaveCount(23);
    const chooser = page.waitForEvent("filechooser");
    await press("Import player");
    await (await chooser).setFiles(await download.path());
    await expect(field(page, "Player name")).toHaveValue("Lou North");
    await expect(number).toHaveValue("24");
    await field(page, "Player name").fill("Lou West");
    await press("Done");
    const ids = await identities(page);
    expect(new Set(ids).size).toBe(24);
    await press("Save team");
    await button(page, "Open Everest Polar Night").waitFor();
    await page.reload();
    await press("Open Everest Polar Night");
    await press("Review 24 players");
    expect(await identities(page)).toEqual(ids);
    await lineup(page).last().press("Enter");
    await expect(field(page, "Player name")).toHaveValue("Lou West");
    await tab(page, "Ratings").press("Enter");
    await expect(slider(page, "reflexes")).toBeDisabled();
  },
);

for (const goalie of [false, true])
  test(
    goalie
      ? "goalie gear inspection follows the catching hand"
      : "skater grip and curve follow the shooting hand",
    { tag: "@accessibility" },
    async ({ page }) => {
      await button(page, "Next").click();
      await button(page, "Next").click();
      await button(page, "Fill them for me").click();
      await lineup(page)
        .nth(goalie ? 18 : 0)
        .click();
      const canvas = page.locator(".club-portrait canvas");
      await expect(canvas).toBeVisible();
      const grips = new Set<string>();
      for (const name of ["Left", "Right"]) {
        await page
          .getByRole("radiogroup", { name: goalie ? "Catches" : "Shoots" })
          .getByRole("radio", { name })
          .check();
        await tab(page, "Gear").click();
        if (!goalie) {
          await button(page, "Gloves").press("Enter");
          await expect(canvas).toHaveAttribute("data-focus", "gloves");
          await expect(canvas).toHaveAccessibleDescription(
            name === "Left"
              ? /right hand over the knob.*left hand under the shaft/
              : /left hand over the knob.*right hand under the shaft/,
          );
          grips.add((await canvas.screenshot()).toString("base64"));
        }
        const views = new Set<string>();
        const angles = [
          ...(goalie ? ["View catcher", "View blocker"] : ["View top hand"]),
          "View blade",
          "View curve",
          "Full kit",
        ];
        for (const label of angles) {
          await button(page, label).press("Enter");
          await expect(canvas).toHaveAttribute(
            "data-focus",
            label === "Full kit"
              ? "full"
              : label === "View top hand"
                ? "grip"
                : label.split(" ")[1],
          );
          if (label === "View curve")
            await expect(canvas).toHaveAccessibleDescription(
              goalie ? /shallow goalie blade/ : /toe curling toward the forehand/,
            );
          views.add((await canvas.screenshot()).toString("base64"));
        }
        expect(views.size).toBe(angles.length);
        await tab(page, "Info").click();
      }
      if (!goalie) expect(grips.size).toBe(2);
    },
  );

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
  await expect(button(page, "Undo")).toHaveAccessibleDescription("the new players");
  await expect(lineup(page)).toHaveCount(23);
  const filled = await identities(page);
  expect(filled.slice(0, 2)).toEqual(before);
  await click("Undo");
  await expect(button(page, "Redo")).toHaveAccessibleDescription("the new players");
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
  await field(page, "Mask color, another color").fill("#099788");
  await click("Pads");
  await field(page, "Pads color, another color").fill("#8948ae");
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
  await expect(field(page, "Mask color, another color")).toHaveValue("#099788");
  await click("Pads");
  await expect(field(page, "Pads color, another color")).toHaveValue("#8948ae");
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
