import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator } from "@playwright/test";

// Clicking an offscreen field would let Playwright scroll it into view. Inspect
// every target as it opens, including occlusion by the sticky panel header.
async function available(fields: Locator, count: number) {
  await expect(fields).toHaveCount(count);
  await expect
    .poll(() =>
      fields.evaluateAll((controls) =>
        controls.flatMap((el) => {
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2;
          const exposed = [r.top + 2, r.bottom - 2].every((y) =>
            el.contains(document.elementFromPoint(x, y)),
          );
          return exposed && r.left >= 0 && r.right <= innerWidth
            ? []
            : [el.getAttribute("aria-label") ?? el.outerHTML.slice(0, 80)];
        }),
      ),
    )
    .toEqual([]);
}

test(
  "TV settings keep Live and all sound levels within reach beside the score",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    test.setTimeout(150000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await button("Pause").click();
    await button("3D").click();
    await expect(page.locator(".arena canvas")).toBeVisible({ timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);

    const trigger = page
      .getByTestId("broadcast-transport")
      .getByRole("button", { name: "Broadcast settings" });
    const panel = page.getByRole("region", { name: "Broadcast settings" });
    const content = panel.getByRole("tabpanel");
    const tab = (name: string) => panel.getByRole("tab", { name, exact: true });
    const live = tab("Live");
    const sound = tab("Sound");
    const close = panel.getByRole("button", { name: "Close broadcast settings" });
    const scoreboard = page.locator(".score-dial");
    const open = async () => {
      if (hasTouch) await trigger.tap();
      else await trigger.press("Enter");
      await expect(close).toBeFocused();
      await expect(live).toHaveAttribute("aria-selected", "true");
    };
    const escape = async () => {
      await page.keyboard.press("Escape");
      await expect(panel).toHaveCount(0);
      await expect(trigger).toBeFocused();
    };
    const fits = async () => {
      await expect(scoreboard).toBeInViewport({ ratio: 1 });
      await expect(panel).toBeInViewport({ ratio: 1 });
      await expect(content).toHaveJSProperty("scrollTop", 0);
      expect(await content.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(
        1,
      );
      const score = (await scoreboard.boundingBox())!;
      const menu = (await panel.boundingBox())!;
      expect(score.x + score.width <= menu.x || score.y + score.height <= menu.y).toBe(true);
    };

    // Resize the same paused game instead of allocating a new WebGL scene
    // for every orientation.
    const sizes = hasTouch
      ? [
          [390, 844],
          [667, 375],
          [844, 390],
          [320, 680],
        ]
      : [[1360, 900]];
    for (const [width, height] of sizes) {
      await test.step(width + " × " + height, async () => {
        await page.setViewportSize({ width, height });
        await open();
        await available(live.or(sound).or(tab("Picture")).or(tab("Options")), 4);
        await available(
          panel
            .getByRole("combobox", { name: /^(Announcers|Game speed|Camera)$/ })
            .or(panel.getByRole("checkbox", { name: "Captions" })),
          4,
        );
        await fits();
        if (hasTouch) await sound.tap();
        else await live.press("ArrowRight");
        await expect(sound).toHaveAttribute("aria-selected", "true");
        await available(panel.getByRole("slider"), 6);
        await fits();
        await escape();
      });
    }
    if (!hasTouch) return;
    await page.addStyleTag({ content: ":root { font-size: 200% !important }" });
    await open();
    for (const target of [live, sound, tab("Picture"), tab("Options")]) {
      if (target === live) await live.focus();
      else await page.keyboard.press("ArrowRight");
      await expect(target).toBeFocused();
      await expect(target).toHaveAttribute("aria-selected", "true");
      await expect(target).toBeInViewport({ ratio: 1 });
      expect(await panel.evaluate((p) => p.scrollWidth - p.clientWidth)).toBeLessThanOrEqual(1);
      expect(await content.evaluate((p) => p.scrollWidth - p.clientWidth)).toBeLessThanOrEqual(1);
    }
    const report = await new AxeBuilder({ page })
      .include(".blipit-panel")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
    await escape();
  },
);
