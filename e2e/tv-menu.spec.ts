import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Locator, type Page } from "@playwright/test";

const button = (target: Page | Locator, name: string) =>
  target.getByRole("button", { name, exact: true });
const controls = (page: Page) => page.getByRole("toolbar", { name: "Broadcast controls" });
const bench = (page: Page) => page.getByTestId("broadcast-manager-panel");
async function start(page: Page, managed = false) {
  page.setDefaultTimeout(35000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/exhibition/new");
  await page.getByLabel("Game seed").fill("winter0");
  if (managed) await page.getByRole("radio", { name: /^Away \(/ }).check();
  await page.getByRole("radio", { name: "Classic", exact: true }).check();
  await button(page, "Drop the puck").click();
  await expect(page.locator(".bug")).toBeVisible();
  if (managed) await expect(button(page, "Press high")).toBeVisible();
  await button(page, "Pause").click();
}
async function audit(page: Page, label: string) {
  expect
    .soft(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      label + " overflow",
    )
    .toBeLessThanOrEqual(1);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  if (violations.length)
    await test.info().attach(label + ".json", {
      body: JSON.stringify(violations, null, 2),
      contentType: "application/json",
    });
  expect
    .soft(
      violations.map((v) => [v.id, v.nodes.length, v.nodes[0].target, v.nodes[0].failureSummary]),
      label,
    )
    .toEqual([]);
}

// Keep the DOM and action trace without repeated GPU readbacks on software WebGL.
test.use({ trace: { mode: "retain-on-failure", screenshots: false } });

test.describe("Broadcast menus", { tag: "@accessibility" }, () => {
  test.describe.configure({ timeout: 240000 });
  test("keyboard playback commands respect the viewer's shortcut preference", async ({ page }) => {
    await start(page);
    const clock = page.locator(".time b");
    const shortcuts = page.getByRole("checkbox", { name: "Keyboard shortcuts", exact: true });
    const initial = await clock.innerText();
    await button(page, "Broadcast settings").press("Enter");
    await shortcuts.uncheck();
    await expect(page.getByText("Shortcut keys", { exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    for (const key of ["k", "n", "f"]) await page.keyboard.press(key);
    await expect(button(page, "Resume")).toBeVisible();
    await expect(clock).toHaveText(initial);
    const expanded = () => page.evaluate(() => Boolean(document.fullscreenElement));
    expect(await expanded()).toBe(false);
    await button(page, "Broadcast settings").press("Enter");
    await shortcuts.check();
    await page.keyboard.press("Escape");
    // Opening events can be faceoffs and substitutions at the same clock reading.
    for (let i = 0; i < 6 && (await clock.innerText()) === initial; i++)
      await page.keyboard.press("n");
    await expect(clock).not.toHaveText(initial);
    await expect(button(page, "Resume")).toBeVisible();
    await page.keyboard.press("k");
    await expect(button(page, "Pause")).toBeVisible();
    await page.keyboard.press("k");
    await expect(button(page, "Resume")).toBeVisible();
    if (await page.evaluate(() => document.fullscreenEnabled)) {
      await page.keyboard.press("f");
      await expect.poll(expanded).toBe(true);
      await page.keyboard.press("f");
      await expect.poll(expanded).toBe(false);
    }
  });
  test("spectator style, confirmed reset and manager controls share the same bench", async ({
    page,
  }) => {
    await start(page);
    const trigger = button(page, "Manager Mode");
    await trigger.press("Enter");
    const panel = bench(page);
    await expect(panel.getByText("AI simulation style")).toBeVisible();
    await expect(panel.getByLabel("Breakout")).toHaveCount(0);
    const risk = panel.getByRole("slider", { name: "AI risk" });
    await expect(risk).toHaveValue("50");
    await expect(panel.getByText("Defaults", { exact: true })).toBeVisible();
    await risk.press("End");
    await expect(panel.getByText("Custom", { exact: true })).toBeVisible();
    await expect(risk).toHaveAttribute("aria-valuetext", "Bold, 100");
    await audit(page, "spectator");
    const reset = button(panel, "Reset to defaults");
    await reset.press("Enter");
    await expect(button(panel, "Cancel")).toBeFocused();
    await button(panel, "Cancel").press("Enter");
    await expect(reset).toBeFocused();
    await expect(risk).toHaveValue("100");
    await reset.press("Enter");
    await button(panel, "Reset").press("Enter");
    await expect(risk).toHaveValue("50");
    await expect(reset).toHaveAttribute("aria-disabled", "true");
    await panel.getByLabel("Manager Mode").selectOption("0");
    await panel.getByLabel("Breakout").selectOption("Chip");
    await button(panel, "Counter").click();
    await expect(panel.getByLabel("Breakout")).toHaveValue("Stretch");
    await expect(panel.getByLabel("Forecheck")).toHaveValue("1");
    await button(panel, "Press").click();
    await expect(panel.getByLabel("Forecheck")).toHaveValue("3");
    await expect(panel.getByLabel("Breakout")).toHaveValue("Chip");
    await button(panel, "Protect").click();
    await panel.getByLabel("Breakout").selectOption("Chip");
    const plan = panel.getByRole("tab", { name: "Game plan" });
    const lines = panel.getByRole("tab", { name: "Lines" });
    await plan.press("ArrowRight");
    await expect(lines).toBeFocused();
    await panel.getByLabel("Forward line").selectOption("1");
    await panel.getByLabel("Defense pair").selectOption("2");
    await lines.press("End");
    await expect(panel.getByRole("tab", { name: "Decision tuning" })).toBeFocused();
    const threshold = panel.getByRole("slider", { name: /Minimum energy loss/ });
    await threshold.press("Home");
    await panel.getByRole("checkbox", { name: "Power play" }).uncheck();
    await audit(page, "manager");
    await button(page, "Close").click();
    await button(page, "STS bench").click();
    await expect(panel.getByLabel("Breakout")).toHaveValue("Chip");
    await expect(button(panel, "Protect")).toHaveAttribute("aria-pressed", "true");
    await lines.click();
    await expect(panel.getByLabel("Forward line")).toHaveValue("1");
    await expect(panel.getByLabel("Defense pair")).toHaveValue("2");
    await panel.getByText("Decision tuning", { exact: true }).click();
    await expect(threshold).toHaveValue("0");
    await expect(panel.getByRole("checkbox", { name: "Power play" })).not.toBeChecked();
    await reset.click();
    await button(panel, "Reset").click();
    await expect(threshold).toHaveValue("50");
    await expect(panel.getByRole("checkbox", { name: "Power play" })).toBeChecked();
  });

  test("an explicit handoff ends a pending exhibition decision without applying it", async ({
    page,
  }) => {
    await start(page, true);
    const pending = page.getByRole("group", { name: "Manager decision" });
    await button(page, "STS bench").click();
    const panel = bench(page);
    await expect(panel.getByLabel("Manager Mode")).toBeDisabled();
    await button(panel, "Keep current and hand both benches to AI").press("Enter");
    await expect(panel.getByLabel("Manager Mode")).toBeFocused();
    await expect(panel.getByLabel("Manager Mode")).toHaveValue("-1");
    await button(page, "Close").click();
    await expect(pending).toHaveCount(0);
    await expect(button(page, "Manager Mode")).toBeVisible();
    await button(page, "Resume").press("Enter");
    await expect(page.locator(".time b")).not.toHaveText("20:00");
  });
  test("a pending decision survives bench adjustments and describes its paused countdown", async ({
    page,
  }) => {
    await start(page, true);
    const pending = page.getByRole("group", { name: "Manager decision" });
    const timer = pending.getByRole("progressbar", { name: "Decision countdown until auto-skip" });
    await expect(timer).toHaveAttribute("aria-valuetext", /seconds remaining, paused/);
    const seconds = await timer.getAttribute("value");
    await button(page, "STS bench").click();
    const panel = bench(page);
    await expect(panel.getByLabel("Manager Mode")).toBeDisabled();
    await panel.getByLabel("Breakout").selectOption("Stretch");
    await panel.getByRole("tab", { name: "Decision tuning" }).click();
    await expect(panel.getByRole("checkbox", { name: "Opening strategy" })).toBeDisabled();
    await panel.getByRole("slider", { name: "AI risk" }).press("Home");
    await button(page, "Close").click();
    await expect(timer).toHaveAttribute("value", seconds!);
    await button(pending, "Press high").click();
    await expect(pending).toHaveCount(0);
    await button(page, "STS bench").click();
    await expect(panel.getByLabel("Forecheck")).toHaveValue("3");
    await expect(panel.getByLabel("Breakout")).toHaveValue("Stretch");
  });
  test("broadcast toolbar quick controls, settings, More, point of view and radio", async ({
    page,
    hasTouch,
  }) => {
    await start(page);
    await button(page, "3D").click();
    const transport = controls(page);
    await expect(transport).toBeVisible();
    await expect(page.locator(".arena canvas")).toBeVisible();
    const settings = button(transport, "Broadcast settings");
    const more = button(transport, "More");
    const camera = transport.getByLabel("Camera", { exact: true });
    const speed = transport.getByLabel("Game speed");
    if (hasTouch) {
      await expect(camera).toBeHidden();
      await expect(speed).toBeHidden();
    } else {
      await expect(camera).toBeVisible();
      await expect(speed).toBeVisible();
    }
    await settings.press("Enter");
    const panel = page.getByRole("region", { name: "Broadcast settings" });
    await expect(
      page.locator('.transport button[aria-label="Broadcast settings"]'),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(button(panel, "Close broadcast settings")).toBeFocused();
    await panel.getByLabel("Game speed").selectOption("Brisk");
    await panel.getByRole("tab", { name: "Picture" }).click();
    const quality = panel.getByLabel("Graphics quality");
    const canvas = page.locator(".arena canvas");
    for (const tier of ["Low", "Medium", "High", "Ultra"]) {
      await quality.selectOption(tier);
      await expect(canvas).toHaveAttribute("data-quality", tier);
      await expect(panel.getByTestId("picture-info")).toContainText(/\d+ × \d+ px/);
    }
    await quality.selectOption("Auto");
    const lighting = panel.getByRole("combobox", { name: "Arena lighting", exact: true });
    await expect(lighting).toHaveValue("Standard");
    for (const [label, mode] of [
      ["Bright", "Matinee"],
      ["Dim", "Night"],
      ["Standard", "Evening"],
    ] as const) {
      await lighting.selectOption({ label });
      await expect(lighting).toHaveValue(label);
      await expect(canvas).toHaveAttribute("data-lighting", mode);
    }
    await expect(panel.getByTestId("picture-info")).toContainText("adaptive resolution");
    await panel.getByRole("tab", { name: "Live" }).click();
    await panel.getByLabel("Camera", { exact: true }).selectOption("Free");
    await audit(page, "tv-settings");
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    await expect(panel).toHaveCount(0);
    await expect(button(page, "Return to Director")).toBeVisible();
    await button(page, "Return to Director").click();
    await more.press("Enter");
    const extras = page.getByRole("region", { name: "More", exact: true });
    await expect(button(extras, "Close more")).toBeFocused();
    const watching = extras.getByRole("combobox", { name: "Watch from" });
    await expect(watching).toHaveAccessibleDescription(/picture/);
    await audit(page, "tv-more");
    await button(extras, "Stats and play-by-play").press("Enter");
    const report = page.getByRole("region", { name: "Stats and play-by-play" });
    await expect(report.getByRole("table", { name: "Team comparison" })).toContainText(
      "Shots on goal",
    );
    await expect(report.getByRole("heading", { name: "Play-by-play", exact: true })).toBeVisible();
    await audit(page, "stats and plays");
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await more.press("Enter");
    await watching.selectOption("eyes");
    const people = page.getByRole("region", { name: "Whose eyes" });
    await expect(button(people, "Close whose eyes")).toBeFocused();
    const players = people.getByRole("button", { name: /^#\d+/ });
    await expect(players).toHaveCount(40);
    await audit(page, "tv-eyes");
    await players.first().click();
    await expect(more).toBeFocused();
    await expect(button(page, "Change person")).toBeVisible();
    await button(page, "Return to Director").click();
    await more.click();
    await button(extras, "Announcers and sound").click();
    await expect(panel.getByLabel("Game speed")).toHaveValue("Brisk");
    await button(panel, "Close broadcast settings").click();
    await more.click();
    await watching.selectOption("radio");
    await expect(page.getByText("Ice Radio")).toBeVisible();
    await expect(button(page, "Resume")).toBeVisible();
  });
  test("simulation, seat map and named save remain reachable from the picture", async ({
    page,
  }) => {
    await start(page);
    await button(page, "3D").click();
    const transport = controls(page);
    const simulation = button(transport, "Simulation");
    const more = button(transport, "More");
    const extras = page.getByRole("region", { name: "More", exact: true });
    await simulation.press("Enter");
    const panel = page.getByRole("region", { name: "Simulation", exact: true });
    await expect(button(panel, "Close simulation")).toBeFocused();
    const risk = panel.getByRole("slider", { name: "AI risk" });
    await risk.press("ArrowRight");
    await expect(risk).toHaveValue("55");
    await audit(page, "tv-simulation");
    await button(panel, "Close simulation").click();
    await expect(simulation).toBeFocused();
    await more.press("Enter");
    await button(extras, "Choose a seat").click();
    const seats = page.getByRole("region", { name: "Seat map" });
    await expect(button(seats, "Close seat map")).toBeFocused();
    await expect(seats.getByLabel("Section", { exact: true })).toBeVisible();
    await audit(page, "tv-seats");
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await button(page, "Return to Director").click();
    await more.press("Enter");
    await button(extras, "Save game").click();
    await page.getByLabel("Save name").fill("Night watch");
    await button(page, "Save").click();
    await expect(page.getByText("Saved on this device.")).toBeVisible();
    await more.click();
    await button(extras, "Home").click();
    await expect(
      page.getByRole("region", { name: "Games in progress" }).getByText(/Night watch/),
    ).toBeVisible();
  });
  test("broadcast manager panel keeps a paused decision and returns focus to the opener", async ({
    page,
  }) => {
    await start(page, true);
    await button(page, "3D").click();
    const transport = controls(page);
    await expect(transport).toBeVisible();
    const trigger = button(transport, "Manager");
    const choice = page.getByRole("group", { name: "Manager decision" });
    await expect(choice).toBeVisible();
    await trigger.press("Enter");
    const panel = page.getByRole("region", { name: "Manager", exact: true });
    await expect(button(panel, "Close manager")).toBeFocused();
    await expect(choice).toBeHidden();
    await panel.getByLabel("Breakout").selectOption("Chip");
    await audit(page, "tv-manager");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(choice).toBeVisible();
    await button(choice, "Keep current").click();
    await expect(choice).toHaveCount(0);
    await expect(button(transport, "Resume")).toBeVisible();
  });
  test("the paused picture supports PiP or reports an unavailable browser, expands, then returns to Classic", async ({
    page,
  }) => {
    await start(page);
    await button(page, "3D").click();
    const transport = controls(page);
    const more = button(transport, "More");
    const extras = page.getByRole("region", { name: "More", exact: true });
    const expanded = () => page.evaluate(() => document.fullscreenElement !== null);
    const view = page.getByRole("group", { name: "View", exact: true });
    const pop = button(view, "Pop out");
    await expect(view).toBeVisible();
    if (await pop.isVisible()) {
      await expect(pop).toHaveAttribute("aria-pressed", "false");
      await pop.click();
      const pip = () => page.evaluate(() => Boolean(document.pictureInPictureElement));
      const unsupported = page.getByText(/Picture-in-Picture needs a supported browser/);
      await expect
        .poll(async () => (await pip()) || (await unsupported.isVisible()), { timeout: 14000 })
        .toBe(true);
      if (await pip()) {
        await expect(pop).toHaveAttribute("aria-pressed", "true");
        await pop.click();
        await expect.poll(pip).toBe(false);
      } else await expect(unsupported).toBeVisible();
    }
    await expect(button(transport, "Resume")).toBeVisible();
    if (await page.evaluate(() => document.fullscreenEnabled)) {
      await button(view, "Full screen").click();
      await expect.poll(expanded).toBe(true);
      await button(view, "Exit full screen").click();
      await expect.poll(expanded).toBe(false);
    }
    await more.click();
    await extras.getByRole("combobox", { name: "Watch from" }).selectOption("classic");
    await expect(transport).toHaveCount(0);
    await expect(page.locator(".bug")).toBeVisible();
    await expect(button(page, "Resume")).toBeVisible();
  });
  test("announcers follow the chosen picture and the last seat and skater can be revisited", async ({
    page,
  }) => {
    await start(page);
    await button(page, "3D").click();
    const transport = controls(page);
    const settings = button(transport, "Broadcast settings");
    const panel = page.getByRole("region", { name: "Broadcast settings" });
    const camera = panel.getByLabel("Camera", { exact: true });
    const announcers = panel.getByRole("combobox", { name: "Announcers", exact: true });
    const watch = async (picture: string) => {
      await page.keyboard.press("Escape");
      await button(transport, "More").click();
      await page.getByRole("combobox", { name: "Watch from" }).selectOption(picture);
    };
    await settings.click();
    await expect(announcers).toHaveValue("TV");
    await panel.getByRole("tab", { name: "Options" }).click();
    await panel.getByText("Shortcut keys", { exact: true }).click();
    await expect(panel.getByText("Pause or resume")).toBeVisible();
    await audit(page, "tv-keys");
    await panel.getByRole("tab", { name: "Sound" }).click();
    for (const label of [
      /^Ice sounds.*effects volume/,
      /^Alerts.*chime volume/,
      /^Arena PA volume/,
    ])
      await expect(panel.getByRole("slider", { name: label })).toBeVisible();
    await audit(page, "tv-mix");
    await panel.getByRole("tab", { name: "Live" }).click();
    const skater = await camera
      .locator("option")
      .filter({ hasText: / #\d+ · / })
      .first()
      .innerText();
    await camera.selectOption(skater);
    await expect(announcers).toHaveValue("Off");
    await announcers.selectOption("Radio");
    await watch("seat");
    const seat = page.getByRole("region", { name: "Seat map" });
    const section = seat.getByLabel("Section", { exact: true });
    const row = seat.getByRole("slider", { name: "Row, front to back" });
    await section.selectOption({ label: "I · near corner" });
    await row.press("End");
    await page.keyboard.press("Escape");
    await settings.click();
    await expect(announcers).toHaveValue("Off");
    await camera.selectOption("Director");
    await expect(announcers).toHaveValue("TV");
    await watch("eyes");
    await expect(
      page.getByRole("region", { name: "Whose eyes" }).getByRole("button", { pressed: true }),
    ).toContainText(skater.split(" · ")[1]);
    await page.keyboard.press("Escape");
    await settings.click();
    await expect(camera).toHaveValue(skater);
    await expect(announcers).toHaveValue("Radio");
    await watch("seat");
    await expect(section.locator("option:checked")).toHaveText("I · near corner");
    await expect(row).toHaveAttribute("aria-valuetext", "Row 14 of 14");
  });
});
