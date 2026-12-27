import { expect, test, type Page } from "@playwright/test";

test.use({ trace: { mode: "retain-on-failure", screenshots: false } });

// A disabled command must also leave the corresponding key unclaimed.
const handlesNext = (page: Page) =>
  page.evaluate(
    () =>
      !document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "n", bubbles: true, cancelable: true }),
      ),
  );

test(
  "the shared TV controls keep a coaching decision and restore the mixer and focus across panels",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    test.setTimeout(150000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("winter0");
    await page.getByRole("radio", { name: /^Away \(/ }).check();
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await page.getByRole("button", { name: "Drop the puck" }).click();
    await expect(page.getByRole("button", { name: "Press high" })).toBeVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const next = page.getByRole("button", { name: "Next play", exact: true });
    await expect(next).toBeDisabled();
    expect(await handlesNext(page)).toBe(false);
    await page.getByRole("button", { name: "3D", exact: true }).click();
    const bar = page.getByRole("toolbar", { name: "Broadcast controls" });
    await expect(bar).toHaveClass(/blipit-transport/, { timeout: 35000 });
    const prompt = page.getByRole("group", { name: "Manager decision" });
    const timer = prompt.getByRole("progressbar");
    await expect(next).toBeDisabled();
    expect(await handlesNext(page)).toBe(false);
    await expect(timer).toHaveAttribute("aria-valuetext", /paused/);
    const remaining = await timer.getAttribute("value");
    const more = bar.getByRole("button", { name: "More", exact: true });
    if (hasTouch) await more.tap();
    else await more.press("Enter");
    const extras = page.getByRole("region", { name: "More", exact: true });
    await expect(extras.getByRole("list")).toHaveClass(/blipit-more/);
    await expect(extras.getByRole("button", { name: "Pop out" })).toHaveCount(0);
    await extras.getByRole("button", { name: "Announcers and sound" }).press("Enter");
    const settings = page.getByRole("region", { name: "Broadcast settings" });
    await expect(settings.getByRole("button", { name: "Close broadcast settings" })).toBeFocused();
    await expect(settings).toHaveClass(/blipit-panel/);
    await expect(prompt).toBeHidden();
    await expect(page.getByRole("combobox", { name: "Game speed", exact: true })).toHaveCount(1);
    await expect(page.getByRole("combobox", { name: "Camera", exact: true })).toHaveCount(1);
    const sound = settings.getByRole("tab", { name: "Sound" });
    await sound.press("Enter");
    const mixer = settings.locator(".blipit-mixer");
    await expect(mixer.getByRole("slider")).toHaveCount(6);
    const crowd = mixer.getByRole("slider", { name: /Crowd/ });
    await crowd.press("End");
    await crowd.press("ArrowLeft");
    await expect(crowd).toHaveAttribute("aria-valuetext", "99%");
    const mute = mixer.getByRole("button", { name: /^Mute Crowd/ });
    await mute.press("Space");
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    const show = bar.getByRole("button", { name: "Broadcast settings" });
    await show.press("Enter");
    await sound.press("Enter");
    await expect(mute).toHaveAttribute("aria-pressed", "true");
    await mute.press("Space");
    await expect(mute).toHaveAttribute("aria-pressed", "false");
    await expect(crowd).toHaveAttribute("aria-valuetext", "99%");
    await page.keyboard.press("Escape");
    await expect(show).toBeFocused();
    await expect(timer).toHaveAttribute("value", remaining!);
    await prompt.getByRole("button", { name: "Keep current" }).press("Enter");
    await expect(prompt).toHaveCount(0);
    await expect(bar.getByRole("button", { name: "Resume" })).toBeVisible();
    await expect(next).toBeEnabled();
    expect(await handlesNext(page)).toBe(true);
  },
);

test(
  "Radio can skip warmup and exit a replay while preserving the pending decision",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("winter0");
    await page.getByRole("radio", { name: /^Away \(/ }).check();
    await page.getByRole("radio", { name: "Radio", exact: true }).check();
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await button("Drop the puck").press("Enter");
    await expect(button("Skip the introductions")).toBeEnabled();
    await page.keyboard.press("n");
    await expect(button("Press high")).toBeVisible();
    await button("Pause").press("Enter");
    await expect(button("Next play")).toBeDisabled();
    expect(await handlesNext(page)).toBe(false);
    await button("Replay").press("Enter");
    await expect(button("End replay")).toBeEnabled();
    await page.keyboard.press("n");
    await expect(button("Resume")).toBeEnabled();
    await expect(button("Press high")).toBeVisible();
    await expect(button("Next play")).toBeDisabled();
    expect(await handlesNext(page)).toBe(false);
  },
);
