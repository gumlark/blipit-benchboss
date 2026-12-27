import { expect, test } from "@playwright/test";

test(
  "league setup restores the actual step and separates the club draw from the season",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.goto("/leagues/new");
    const next = page.getByRole("button", { name: "Next", exact: true });
    await page.getByRole("button", { name: "16 teams" }).click();
    await next.click();
    const clubs = page.getByLabel("Autogen seed", { exact: true });
    const season = page.getByLabel("Master seed", { exact: true });
    const parity = page.getByRole("slider", { name: "Team parity" });
    await parity.press("Home");
    await expect(parity).toHaveAttribute("aria-valuetext", "Lopsided, 0%");
    await parity.press("End");
    await expect(parity).toHaveAttribute("aria-valuetext", "Balanced, 100%");
    const advanced = page.getByText("Advanced options", { exact: true });
    await expect(season).toBeHidden();
    await advanced.press("Enter");
    await expect(season).toHaveValue(/.+/);
    const original = await clubs.inputValue();
    await season.fill("  ");
    await advanced.press("Enter");
    await next.click();
    await expect(season).toBeFocused();
    await expect(season).toHaveAttribute("aria-invalid", "true");
    await expect(season).toHaveAccessibleDescription(/Enter a seed/);
    await season.fill("repeat-season");
    await expect(clubs).toHaveValue(original);
    await page.getByRole("button", { name: "Re-roll autogen seed" }).press("Enter");
    await expect(clubs).not.toHaveValue(original);
    await expect(season).toHaveValue("repeat-season");
    const draw = await clubs.inputValue();
    await next.click();
    const buttons = page.locator(".alignment-club");
    await expect(buttons).toHaveCount(16);
    const initial = await buttons.allTextContents();
    await page.reload();
    await expect(
      page.getByRole("list", { name: /step 3 of 4, Divisions/ }).locator('[aria-current="step"]'),
    ).toHaveAttribute("aria-current", "step");
    await expect(buttons).toHaveCount(16);
    expect(await buttons.allTextContents()).toEqual(initial);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(season).toHaveValue("repeat-season");
    await expect(clubs).toHaveValue(draw);
    await page.getByRole("button", { name: "Back", exact: true }).press("Enter");
    await expect(page.getByRole("heading", { name: "Start a league · 1 of 4" })).toBeFocused();
    await expect(page.getByRole("list", { name: /step 1 of 4, Format/ })).toBeVisible();
    await next.click();
    await advanced.press("Enter");
    await season.fill("another-schedule");
    await next.click();
    await expect(buttons).toHaveCount(16);
    expect((await buttons.allTextContents()).sort()).toEqual([...initial].sort());
  },
);

test("a single-seed setup from earlier releases can still resume", async ({ page }) => {
  await page.goto("/leagues/new");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByText("Advanced options", { exact: true }).click();
  await expect(page.getByLabel("Autogen seed", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const k = "blipit-ice-league-setup-v1";
    const draft = JSON.parse(sessionStorage.getItem(k)!);
    delete draft.autogenSeed;
    delete draft.step;
    draft.seed = "historic";
    sessionStorage.setItem(k, JSON.stringify(draft));
  });
  await page.reload();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByLabel("Master seed", { exact: true })).toHaveValue("historic");
  await expect(page.getByLabel("Autogen seed", { exact: true })).toHaveValue("historic");
});

test(
  "shared full screen falls back to the viewport, preserves the score, and restores scrolling",
  { tag: "@accessibility" },
  async ({ page }) => {
    test.setTimeout(120000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      Object.defineProperty(document, "fullscreenEnabled", { value: false });
      Object.defineProperty(document, "pictureInPictureEnabled", { value: false });
    });
    await page.goto("/exhibition/new");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await page.getByRole("button", { name: "Drop the puck" }).click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "3D", exact: true }).click();
    const arena = page.locator(".picture.arena");
    await expect(arena.locator("canvas")).toBeVisible({ timeout: 45000 });
    const view = arena.getByRole("group", { name: "View", exact: true });
    await expect(view).toBeVisible();
    await expect(view.getByRole("button", { name: "Pop out" })).toHaveCount(0);
    const more = arena.getByRole("button", { name: "More", exact: true });
    await more.click();
    await expect(view).toBeHidden();
    if (page.viewportSize()!.width <= 710) {
      const rink = await arena.locator("canvas").boundingBox();
      const drawer = await arena.locator(".ice-drawer").boundingBox();
      expect(rink!.height).toBeGreaterThanOrEqual(170);
      expect(rink!.y + rink!.height).toBeLessThanOrEqual(drawer!.y + 1);
    }
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await view.getByRole("button", { name: "Full screen", exact: true }).click();
    await expect(view.getByRole("button", { name: "Exit full screen" })).toBeInViewport();
    await expect(arena).toHaveAttribute("data-fill", "true");
    await expect(arena.locator(".score-dial")).toBeInViewport();
    await expect(arena.getByRole("toolbar")).toBeInViewport();
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
    const box = await arena.boundingBox();
    expect(Math.abs(box!.width - page.viewportSize()!.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(box!.height - page.viewportSize()!.height)).toBeLessThanOrEqual(2);
    await page.keyboard.press("Escape");
    await expect(arena).toHaveAttribute("data-fill", "false");
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
    await expect(arena.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
  },
);

test(
  "save replacement and deletion put Cancel first and preserve the existing games on Escape",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const question = page.getByRole("alertdialog");
    for (let i = 0; i < 4; i++) {
      await page.goto("/exhibition/new");
      await page.getByLabel("Game seed").fill("capacity-" + i);
      await page.getByRole("radio", { name: "Classic", exact: true }).check();
      await button("Drop the puck").press("Enter");
      if (i === 3) break;
      await button("Pause").click();
      await button("Save game").click();
      await page.getByLabel("Save name").fill("Night " + i);
      await button("Save").press("Enter");
      await expect(page.getByText("Saved on this device.")).toBeVisible();
    }
    await expect(question).toHaveAccessibleDescription(/Night 0/);
    await expect(button("Cancel")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(button("Drop the puck")).toBeFocused();
    await button("Drop the puck").press("Enter");
    await button("Replace save").press("Enter");
    await button("Pause").click();
    await button("Save game").click();
    await page.getByLabel("Save name").fill("Night 3");
    await button("Save").press("Enter");
    await expect(page.getByText("Saved on this device.")).toBeVisible();
    await page.goto("/saves");
    await expect(button("Delete")).toHaveCount(3);
    await expect(page.getByText("Night 0")).toHaveCount(0);
    for (const title of ["Night 1", "Night 2", "Night 3"])
      await expect(page.getByText(title, { exact: true })).toBeVisible();
    const first = button("Delete").first();
    await first.press("Enter");
    await expect(question).toHaveAccessibleName(/Delete Night 3/);
    await expect(button("Cancel")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(first).toBeFocused();
    await expect(button("Delete")).toHaveCount(3);
    await first.press("Enter");
    await button("Delete save").press("Enter");
    await expect(button("Delete")).toHaveCount(2);
    await page.reload();
    await expect(button("Delete")).toHaveCount(2);
  },
);

test(
  "the shared day picker keeps all fixtures browseable and only today's games playable",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.goto("/leagues/new");
    const hit = (name: string) => page.getByRole("button", { name, exact: true }).press("Enter");
    await hit("Next");
    await hit("Next");
    await hit("Create League");
    await hit("Schedule");
    const nav = page.getByRole("navigation", { name: "Schedule days" });
    const days = nav.getByRole("combobox", { name: "Schedule day" });
    await expect(nav.getByRole("button", { name: "Yesterday" })).toBeDisabled();
    await hit("Tomorrow");
    await expect(days).toHaveValue("2");
    await expect(page.getByRole("button", { name: "Watch", exact: true })).toHaveCount(0);
    await expect(page.getByText(/Finish day 1/)).toBeVisible();
    await hit("Today");
    await expect(page.getByRole("button", { name: "Watch", exact: true })).toHaveCount(4);
    await days.selectOption("all");
    await expect(page.locator(".season-fixture")).toHaveCount(56);
    await expect(page.getByRole("button", { name: "Watch", exact: true })).toHaveCount(4);
    await page.reload();
    await expect(days).toHaveValue("all");
    await expect(page.getByRole("heading", { name: "Day 14", exact: true })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 720 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1);
  },
);
