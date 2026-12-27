import { expect, test, type Locator, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const names = (clubs: Locator) =>
  clubs.evaluateAll((elements) => elements.map((e) => e.textContent!.trim()));
async function openDraw(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/leagues/new");
  await button(page, "16 teams").click();
  await button(page, "Next").click();
  await page.getByText("Advanced options", { exact: true }).click();
  await page.getByLabel("Master seed", { exact: true }).fill("alignment");
  await button(page, "Next").click();
  await expect(page.getByRole("region", { name: "Division assignment" })).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}
async function fit(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
}

test("all four divisions fit, swap between conferences, validate names and keep alignment through review", async ({
  page,
  hasTouch,
}) => {
  await openDraw(page);
  const clubs = page.locator(".alignment-club");
  await expect(clubs).toHaveCount(16);
  const before = await names(clubs);
  expect(new Set(before).size).toBe(16);
  expect(
    await clubs.evaluateAll((rows) =>
      rows.every((row) => {
        const r = row.getBoundingClientRect();
        return (
          r.height >= 40 &&
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          r.left >= 0 &&
          r.right <= innerWidth
        );
      }),
    ),
  ).toBe(true);
  await fit(page);
  await expect(button(page, "Next")).toBeInViewport({ ratio: 1 });
  const activate = async (target: Locator) => (hasTouch ? target.tap() : target.click());
  await activate(clubs.first());
  await expect(clubs.first()).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "Cancel swap")).toBeVisible();
  await activate(clubs.last());
  const after = [before[15], ...before.slice(1, 15), before[0]];
  expect(await names(clubs)).toEqual(after);
  await expect(page.getByRole("status")).toContainText("traded places");
  await expect(clubs.first()).toHaveAttribute("aria-pressed", "false");
  const west = page.getByLabel("Conference 2", { exact: true });
  const north = page.getByLabel("Division 1", { exact: true });
  await north.fill("  ");
  await button(page, "Next").click();
  await expect(page.getByRole("alert")).toHaveText("Name both conferences and all four divisions.");
  await expect(north).toBeFocused();
  await expect(north).toHaveAttribute("aria-invalid", "true");
  await north.fill("Mountain");
  await west.fill("Pacific");
  await button(page, "Next").click();
  await expect(page.getByRole("region", { name: "League alignment" })).toBeVisible();
  await expect(page.getByText("Pacific", { exact: true })).toBeVisible();
  await expect(page.getByText("Mountain", { exact: true })).toBeVisible();
  expect(await names(clubs)).toEqual(after);
  await activate(clubs.first());
  await expect(page.getByLabel("Who will you manage?").locator("option:checked")).toHaveText(
    after[0],
  );
  await button(page, "Back").click();
  await expect(north).toHaveValue("Mountain");
  await expect(west).toHaveValue("Pacific");
  expect(await names(clubs)).toEqual(after);
  await button(page, "Next").click();
  await expect(clubs.first()).toHaveAttribute("aria-pressed", "true");
  await fit(page);
  await page.getByLabel("League name").fill("Mountain Draw");
  await button(page, "Create League").click();
  await expect(page.getByRole("button", { name: "Play in Manager Mode" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Play in Manager Mode" })).toBeVisible();
  await fit(page);
});

test("@accessibility draw supports keyboard traversal, cancelling and redrawing with visible focus and narrow reflow", async ({
  page,
}) => {
  await openDraw(page);
  const clubs = page.locator(".alignment-club");
  await expect(page.getByRole("heading", { name: "Start a league · 3 of 4" })).toBeFocused();
  await expect(page.getByRole("list", { name: /step 3 of 4, Divisions/ })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(button(page, "Discard draft")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Format")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Clubs")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, "Draw again")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Conference 1", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Division 1", { exact: true })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(clubs.first()).toBeFocused();
  await expect(clubs.first()).toHaveCSS("outline-style", "solid");
  await expect(clubs.first()).toHaveAccessibleName((await names(clubs))[0]);
  await expect(clubs.first()).toHaveAccessibleDescription("East · North");
  const old = await names(clubs);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(clubs.nth(4)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(clubs.nth(5)).toBeFocused();
  await page.keyboard.press("Enter");
  const swapped = old.slice();
  [swapped[0], swapped[5]] = [swapped[5], swapped[0]];
  expect(await names(clubs)).toEqual(swapped);
  await expect(clubs.nth(5)).toBeFocused();
  await page.keyboard.press("Space");
  await page.keyboard.press("End");
  await expect(clubs.last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("status")).toHaveText("Selection cleared.");
  await page.keyboard.press("Home");
  await expect(clubs.first()).toBeFocused();
  await page.keyboard.press("Space");
  await button(page, "Cancel swap").click();
  await expect(clubs.first()).toBeFocused();
  expect(await names(clubs)).toEqual(swapped);
  await button(page, "Draw again").click();
  const draw = await names(clubs);
  expect(draw).not.toEqual(swapped);
  expect(draw.slice().sort()).toEqual(old.slice().sort());
  await page.setViewportSize({ width: 320, height: 680 });
  await fit(page);
  const title = "Pacific North Conference";
  await page.getByLabel("Conference 2", { exact: true }).fill(title);
  await page.getByLabel("Division 4", { exact: true }).fill("Continental Coastal");
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await fit(page);
  await expect(clubs.last()).toHaveAccessibleDescription(title + " · Continental Coastal");
  await clubs.first().press("End");
  await expect(clubs.last()).toBeFocused();
  await expect(clubs.last()).toBeInViewport();
  await button(page, "Next").click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  await fit(page);
});

test("@accessibility division review uses visual columns and the draw keeps reverse focus clear at 200%", async ({
  page,
}) => {
  await openDraw(page);
  const clubs = page.locator(".alignment-club");
  await page.getByLabel("Division 1", { exact: true }).fill("MMMMMMMMMMMMMMMMMMMMMMMM");
  await button(page, "Next").click();
  await expect(page.getByRole("region", { name: "League alignment" })).toBeVisible();
  await clubs.first().press("ArrowRight");
  await expect(clubs.nth(4)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(clubs.first()).toBeFocused();
  await button(page, "Back").click();
  await expect(page.getByRole("region", { name: "Division assignment" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 680 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await clubs.first().press("Space");
  await expect(button(page, "Cancel swap")).toBeVisible();
  await page.keyboard.press("End");
  const controls = page.locator(".alignment-board").locator("input, button");
  await expect(controls).toHaveCount(22);
  for (let i = 21; i >= 0; i--) {
    if (i !== 21) await page.keyboard.press("Shift+Tab");
    const control = controls.nth(i);
    await expect(control).toBeFocused();
    await expect(control).toBeInViewport({ ratio: 1 });
    expect(
      await control.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const mid = r.left + r.width / 2;
        return [r.top + 2, r.bottom - 2].every((y) =>
          el.contains(document.elementFromPoint(mid, y)),
        );
      }),
      `Control ${i + 1} should be visible clear of the sticky header and swap message`,
    ).toBe(true);
  }
  await fit(page);
});

test("@accessibility rejects matching group names and rechecks a resumed review before creation", async ({
  page,
}) => {
  await openDraw(page);
  const west = page.getByLabel("Conference 2", { exact: true });
  const south = page.getByLabel("Division 4", { exact: true });
  const alert = page.getByRole("alert");
  await page.getByLabel("Conference 1", { exact: true }).fill("  Great   Lakes  ");
  await west.fill("great lakes");
  await button(page, "Next").press("Enter");
  await expect(west).toBeFocused();
  await expect(west).toHaveAccessibleDescription("Give the two conferences different names.");
  await expect(west).toHaveAttribute("aria-invalid", "true");
  await west.fill("West");
  await expect(alert).toHaveCount(0);
  await button(page, "Next").click();
  await expect(page.getByText("Great Lakes", { exact: true })).toBeVisible();
  await button(page, "Divisions").click();
  await south.fill(" NORTH ");
  await button(page, "Next").click();
  await expect(south).toBeFocused();
  await expect(south).toHaveAccessibleDescription(
    "Give the two divisions in West different names.",
  );
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1);
  await south.fill("South");
  await button(page, "Next").click();
  await expect(button(page, "Create League")).toBeEnabled();

  // An older draft could already be at Review with ambiguous division names.
  await page.evaluate(() => {
    const key = "blipit-ice-league-setup-v1";
    const draft = JSON.parse(sessionStorage.getItem(key)!);
    draft.divisions[3] = " north ";
    sessionStorage.setItem(key, JSON.stringify(draft));
  });
  await page.reload();
  await button(page, "Create League").click();
  await expect(south).toBeFocused();
  await expect(south).toBeInViewport();
  await expect(alert).toHaveText("Give the two divisions in West different names.");
  await south.fill("South");
  await button(page, "Next").click();
  await button(page, "Create League").click();
  await expect(page.locator(".season-standings").first()).toBeVisible();
});
