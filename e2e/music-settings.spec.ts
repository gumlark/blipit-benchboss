import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function openHelpSettings(page: Page) {
  const bar = page.getByRole("banner");
  const more = bar.getByRole("button", { name: "More pages and settings" });
  const settings = bar.getByRole("button", { name: "Settings", exact: true });
  await expect(page.getByRole("heading", { name: "How to Play", level: 1 })).toBeVisible();
  const compact = await more.isVisible();
  if (compact) await more.click();
  await settings.press("Enter");
  const panel = bar.getByRole("region", { name: "Settings", exact: true });
  const mixer = panel.getByRole("group", { name: "Audio", exact: true });
  return { mixer, trigger: compact ? more : settings };
}

test(
  "Help offers the six sound channels with Voice and Music reachable first",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/help");
    const { mixer, trigger } = await openHelpSettings(page);
    await expect(mixer.getByRole("slider")).toHaveCount(6);
    await expect(mixer.getByRole("button")).toHaveCount(6);
    for (const channel of ["Voice", "Music"]) {
      const level = mixer.getByRole("slider", { name: channel + " volume", exact: true });
      const mute = mixer.getByRole("button", { name: "Mute " + channel, exact: true });
      for (const control of [level, mute]) {
        await expect(control).toBeInViewport({ ratio: 1 });
        await page.keyboard.press("Tab");
        await expect(control).toBeFocused();
        const bounds = await control.boundingBox();
        expect(Math.min(bounds!.width, bounds!.height)).toBeGreaterThanOrEqual(44);
      }
      const before = await level.inputValue();
      if (hasTouch) await mute.tap();
      else await mute.press("Space");
      await expect(mute).toHaveAttribute("aria-pressed", "true");
      await expect(level).toHaveValue("0");
      await mute.press("Enter");
      await expect(level).toHaveValue(before);
    }
    const scan = await new AxeBuilder({ page })
      .include("[data-testid=broadcast-settings]")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  },
);

test(
  "Music and Alerts keep independent levels and mute states after a reload",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/help");
    const { mixer } = await openHelpSettings(page);
    const music = mixer.getByRole("slider", { name: "Music volume", exact: true });
    const alerts = mixer.getByRole("slider", { name: "Alerts and chime volume", exact: true });
    const muteMusic = mixer.getByRole("button", { name: "Mute Music", exact: true });
    const muteAlerts = mixer.getByRole("button", { name: "Mute Alerts", exact: true });
    const checkMix = async (musicLevel: number, alertsLevel: number) => {
      await expect(music).toHaveValue(String(musicLevel));
      await expect(alerts).toHaveValue(String(alertsLevel));
      await expect(muteMusic).toHaveAttribute("aria-pressed", String(musicLevel === 0));
      await expect(muteAlerts).toHaveAttribute("aria-pressed", String(alertsLevel === 0));
    };

    await music.press("End");
    await music.press("ArrowLeft");
    await alerts.press("Home");
    await alerts.press("ArrowRight");
    await checkMix(99, 1);

    await muteMusic.press("Space");
    await alerts.press("ArrowRight");
    await checkMix(0, 2);
    await page.reload();
    await openHelpSettings(page);
    await checkMix(0, 2);
    await muteMusic.press("Space");
    await checkMix(99, 2);

    await muteAlerts.press("Enter");
    await music.press("ArrowLeft");
    await checkMix(98, 0);
    await page.reload();
    await openHelpSettings(page);
    await checkMix(98, 0);
    await muteAlerts.press("Enter");
    await checkMix(98, 2);
  },
);
