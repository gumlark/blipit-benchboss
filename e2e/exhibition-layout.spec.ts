import { expect, test, type Locator } from "@playwright/test";

async function unobstructed(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 1 });
  await expect
    .poll(() =>
      control.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [r.top + 2, r.bottom - 2].every((y) =>
          el.contains(document.elementFromPoint(r.x + r.width / 2, y)),
        );
      }),
    )
    .toBe(true);
}

test(
  "exhibition pairs both lineups around Swap with the launch action ready",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    if (hasTouch) await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    const byName = (name: string) => page.getByRole("button", { name, exact: true });
    const away = page.getByLabel("Away club", { exact: true });
    const home = page.getByLabel("Home club", { exact: true });
    const goalies = page.getByRole("combobox", { name: "Starting goalie", exact: true });
    const swap = byName("Swap home and away");
    const play = byName("Drop the puck");
    await expect(play).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    for (const control of [away, home, goalies.first(), goalies.last(), swap, play])
      await unobstructed(control);
    const left = await away.boundingBox(),
      center = await swap.boundingBox(),
      right = await home.boundingBox();
    expect(left!.x + left!.width).toBeLessThan(center!.x);
    expect(right!.x).toBeGreaterThan(center!.x + center!.width);
    const id = await away.inputValue();
    await goalies.first().selectOption("19");
    await goalies.first().press("Tab");
    await expect(swap).toBeFocused();
    if (hasTouch) await swap.tap();
    else await swap.press("Enter");
    await expect(home).toHaveValue(id);
    await expect(goalies.last()).toHaveValue("19");
    await swap.press("Tab");
    await expect(page.getByRole("button", { name: /^Customize / }).last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(home).toBeFocused();
    const tv = page.getByRole("radio", { name: "3D", exact: true });
    const classic = page.getByRole("radio", { name: "Classic", exact: true });
    await expect(tv).toBeChecked();
    await tv.press("ArrowLeft");
    await expect(classic).toBeChecked();
    await classic.press("ArrowRight");
    await expect(tv).toBeChecked();
    await unobstructed(swap);
    await page.setViewportSize({ width: 320, height: 680 });
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth))
      .toBeLessThanOrEqual(1);
    await away.focus();
    await unobstructed(away);
    await swap.focus();
    await unobstructed(swap);
    await home.focus();
    await unobstructed(home);
    const seed = page.getByLabel("Game seed");
    await seed.fill("keyboard");
    await unobstructed(seed);
    await play.focus();
    await unobstructed(play);
  },
);

test(
  "Swap stays visible when text grows after keyboard focus",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto("/exhibition/new");
    const goalie = page.getByRole("combobox", { name: "Starting goalie", exact: true }).first();
    const swap = page.getByRole("button", { name: "Swap home and away", exact: true });
    await expect(goalie).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await goalie.press("Tab");
    await expect(swap).toBeFocused();
    await unobstructed(swap);
    await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
    await unobstructed(swap);
    await expect(swap).toBeFocused();
  },
);
