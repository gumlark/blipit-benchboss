import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

function soundControls(mixer: Locator) {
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

  return { music, alerts, muteMusic, muteAlerts, checkMix };
}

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
    const { music, alerts, muteMusic, muteAlerts, checkMix } = soundControls(mixer);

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

test(
  "Help and a game share sound levels and mute memory without changing the live broadcast",
  { tag: "@accessibility" },
  async ({ page: help, context }) => {
    await help.emulateMedia({ reducedMotion: "reduce" });
    await help.goto("/help");
    const helpMix = soundControls((await openHelpSettings(help)).mixer);
    const helpMode = help.getByRole("combobox", { name: "Announcers", exact: true });

    const game = await context.newPage();
    await game.emulateMedia({ reducedMotion: "reduce" });
    await game.goto("/exhibition/new");
    await game.getByRole("radio", { name: "Radio", exact: true }).check();
    const button = (name: string) => game.getByRole("button", { name, exact: true });
    await button("Drop the puck").press("Enter");
    await expect(game.getByText("Ice Radio")).toBeVisible();
    await button("Pause").click();
    const clock = await game.locator(".time b").innerText();
    await button("Broadcast settings").click();
    const panel = game.getByRole("dialog");
    const gameMix = soundControls(panel);
    const gameMode = panel.getByRole("combobox", { name: "Announcers", exact: true });
    await expect(gameMode).toHaveValue("Radio");
    await expect(helpMode).toHaveValue("TV");

    // Changing a fader from either page must preserve the other page's choices.
    await helpMode.selectOption("Off");
    await helpMix.music.press("End");
    await helpMix.music.press("ArrowLeft");
    await expect(gameMix.music).toHaveValue("99");
    await expect(gameMode).toHaveValue("Radio");
    await gameMix.alerts.press("Home");
    await gameMix.alerts.press("ArrowRight");
    await helpMix.checkMix(99, 1);
    await expect(helpMode).toHaveValue("Off");

    await helpMix.muteMusic.press("Space");
    await gameMix.checkMix(0, 1);
    await gameMix.muteAlerts.press("Space");
    await helpMix.checkMix(0, 0);
    await help.reload();
    await openHelpSettings(help);
    await helpMix.checkMix(0, 0);

    // Restore each channel from the opposite tab, including the reloaded one.
    await gameMix.muteMusic.press("Enter");
    await helpMix.checkMix(99, 0);
    await helpMix.muteAlerts.press("Enter");
    await gameMix.checkMix(99, 1);
    await expect(gameMode).toHaveValue("Radio");
    await game.keyboard.press("Escape");
    await expect(button("Resume")).toBeVisible();
    await expect(game.getByText("Ice Radio")).toBeVisible();
    await expect(game.locator(".time b")).toHaveText(clock);
  },
);
