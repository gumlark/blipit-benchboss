import { expect, test } from "@playwright/test";
import { info, start, startPenaltyShot, step, validApproach } from "@blipit/engine";
import { makeLeague } from "@blipit/league";

test(
  "penalty shot score, names and outcome stay clear of the puck and goal",
  { tag: "@accessibility" },
  async ({ page }, profile) => {
    const phone = profile.project.name === "phone";
    const [away, home] = makeLeague("approach");
    const checkpoint = start(away, home, "angles-4");
    for (let i = 0; checkpoint.phase !== "play" && i < 20; i++) step(checkpoint);
    expect(checkpoint.phase).toBe("play");
    startPenaltyShot(checkpoint, phone ? 0 : 20);
    for (let i = 0; i < (phone ? 27 : 25); i++) step(checkpoint);
    expect(validApproach(checkpoint)).toBe(true);
    const attempt = checkpoint.approach!;
    const shooter = info(checkpoint, attempt.shooter).name;
    const keeper = info(checkpoint, attempt.goalie).name;
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/exhibition/new");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await button("Pause").click();
    // Seed only the test slot. Reload exercises the production validation,
    // renderer and menus. No interception is active during the checks.
    await page.evaluate((game) => {
      localStorage.setItem(
        "ice:settings:v1",
        JSON.stringify({ view: "Classic", speed: "Slow", replays: false }),
      );
      for (const action of ["add", "put"] as const) {
        const original = IDBObjectStore.prototype[action];
        IDBObjectStore.prototype[action] = function (...args) {
          const row = args[0];
          if (typeof row?.id === "string" && row.id.startsWith("slot:")) {
            const slot = JSON.parse(row.value);
            slot.game = { ...game, id: slot.game.id };
            args[0] = { ...row, value: JSON.stringify(slot) };
          }
          return Reflect.apply(original, this, args);
        };
      }
    }, checkpoint);
    await button("Save game").click();
    await page.getByLabel("Save name").fill("Penalty shot");
    await button("Save").click();
    await expect(page.getByText("Saved on this device.")).toBeVisible();
    await page.reload();
    await button("Pause").press("Enter");
    await expect(button("Resume")).toBeVisible();
    await button("3D").press("Enter");
    const canvas = page.locator(".arena canvas");
    await expect(canvas).toHaveAttribute("data-shot", "High slot", { timeout: 60000 });
    const status = page.locator(".telecast > .attempt");
    await expect(status).toHaveRole("status");
    for (const text of ["Penalty shot", shooter, keeper, phone ? "Goal" : "Saved"])
      await expect(status).toContainText(text);
    const dial = page.locator(".score-dial");
    await dial.press("Enter");
    const details = page.locator(".score-extra");
    await expect(details).toContainText("Shooter · " + shooter);
    await expect(details).toContainText("Goalie · " + keeper);
    await dial.press("Enter");
    await expect(dial).toBeFocused();
    const sizes = phone
      ? [
          [390, 844],
          [320, 720],
          [844, 390],
        ]
      : [[1360, 900]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await expect
        .poll(() =>
          page.evaluate(() => {
            const bounds = (q: string) => document.querySelector(q)!.getBoundingClientRect();
            const ice = bounds(".arena canvas"),
              score = bounds(".score-dial"),
              matchup = bounds(".telecast > .attempt"),
              toolbar = bounds(".transport");
            // Graphics can sit above the lane or to either side on landscape.
            // Leave space for the net beneath the crease.
            return Math.min(
              matchup.left - score.right,
              Math.max(
                ice.left + 0.4 * ice.width - score.right,
                ice.top + 0.21 * ice.height - score.bottom,
              ),
              Math.max(
                matchup.left - ice.left - 0.6 * ice.width,
                ice.top + 0.21 * ice.height - matchup.bottom,
              ),
              toolbar.top - (ice.top + 0.9 * ice.height),
              innerWidth - document.documentElement.scrollWidth,
            );
          }),
        )
        .toBeGreaterThanOrEqual(-1);
    }
  },
);
