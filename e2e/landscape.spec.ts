import { expect, test } from "@playwright/test";

test(
  "the live score and toolbar fit below the sticky header on landscape entry",
  { tag: "@accessibility" },
  async ({ page }, info) => {
    test.setTimeout(120000);
    const phone = info.project.name === "phone";
    await page.setViewportSize(phone ? { width: 844, height: 390 } : { width: 1000, height: 560 });
    await page.goto("/exhibition/new");
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await button("Pause").click();
    await button("3D").click();
    const bar = page.getByTestId("broadcast-transport");
    const bug = page.locator(".score-dial");
    const view = page.getByRole("group", { name: "View", exact: true });
    await expect(bar).toBeVisible();
    const fit = async () => {
      await expect
        .poll(() =>
          page.evaluate(() => {
            const bar = document.querySelector(".transport")!.getBoundingClientRect();
            const bug = document.querySelector(".score-dial")!.getBoundingClientRect();
            const header = document.querySelector(".sports-header")!.getBoundingClientRect();
            return Math.min(
              bug.top - header.bottom,
              innerHeight - bar.bottom,
              bar.left,
              innerWidth - bar.right,
            );
          }),
        )
        .toBeGreaterThanOrEqual(-0.5);
      await expect(bug).toBeInViewport({ ratio: 1 });
      await expect(bar).toBeInViewport({ ratio: 1 });
      await expect(view).toBeInViewport({ ratio: 1 });
      const score = (await bug.boundingBox())!;
      const actions = (await view.boundingBox())!;
      expect(score.x + score.width <= actions.x || score.y + score.height <= actions.y).toBe(true);
    };
    await fit();
    await button("Broadcast settings").click();
    await expect(page.getByRole("region", { name: "Broadcast settings" })).toBeInViewport({
      ratio: 1,
    });
    await page.keyboard.press("Escape");
    await expect(button("Broadcast settings")).toBeFocused();
    await fit();
    if (phone) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.setViewportSize({ width: 844, height: 390 });
      await fit();
    }
  },
);
