import { expect, test } from "@playwright/test";

test.use({ trace: { mode: "retain-on-failure", screenshots: false } });

test(
  "the shared TV controls keep a coaching decision and restore the mixer and focus across panels",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    test.setTimeout(150000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("winter0");
    await page.getByLabel("Manager Mode").selectOption("0");
    await page.getByRole("button", { name: "Drop the puck" }).click();
    await expect(page.getByRole("button", { name: "Press high" })).toBeVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "3D", exact: true }).click();
    const bar = page.getByRole("toolbar", { name: "Broadcast controls" });
    await expect(bar).toHaveClass(/blipit-transport/, { timeout: 35000 });
    const prompt = page.getByRole("group", { name: "Manager decision" });
    const timer = prompt.getByRole("progressbar");
    await expect(timer).toHaveAttribute("aria-valuetext", /paused/);
    const remaining = await timer.getAttribute("value");
    const more = bar.getByRole("button", { name: "More", exact: true });
    if (hasTouch) await more.tap();
    else await more.press("Enter");
    const extras = page.getByRole("region", { name: "More", exact: true });
    await expect(extras.getByRole("list")).toHaveClass(/blipit-more/);
    await expect(extras.getByRole("button", { name: "Picture in Picture" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await extras.getByRole("button", { name: "Announcers and sound" }).press("Enter");
    const settings = page.getByRole("region", { name: "Broadcast settings" });
    await expect(settings.getByRole("button", { name: "Close broadcast settings" })).toBeFocused();
    await expect(settings).toHaveClass(/blipit-panel/);
    await expect(prompt).toBeHidden();
    await expect(page.getByRole("combobox", { name: "Game speed", exact: true })).toHaveCount(1);
    await expect(page.getByRole("combobox", { name: "Camera", exact: true })).toHaveCount(1);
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
  },
);
