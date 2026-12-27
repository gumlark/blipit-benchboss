import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test(
  "an incomplete hand-picked field focuses a visible error beside the wizard actions",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 680 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/leagues/new");
    const next = button(page, "Next");
    await expect(next).toBeVisible();
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    await button(page, "16 teams").click();
    await next.click();
    await button(page, "Hand-pick").click();
    await next.press("Enter");
    const error = page.getByRole("alert");
    await expect(error).toContainText("Select exactly 16 clubs.");
    await expect(error).toBeFocused();
    // A bounding box can sit inside the viewport but behind the fixed action row.
    await expect
      .poll(() =>
        error.evaluate((el) => {
          const { x, y, width } = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(x + width / 2, y + 3));
        }),
      )
      .toBe(true);
    await expect(next).toBeInViewport({ ratio: 1 });
  },
);

test(
  "reselecting the current size and source preserves a resumed mixed draw and manager",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/leagues/new");
    const next = button(page, "Next");
    const size = button(page, "16 teams");
    const source = button(page, "Mixed");
    await size.click();
    await next.click();
    await source.click();
    const owned = page.locator(".season-club").first();
    await owned.click();
    await next.click();
    const draw = page.locator(".alignment-club");
    await expect(draw).toHaveCount(16);
    await draw.first().click();
    await draw.last().click();
    const order = await draw.allTextContents();
    await next.click();
    const manager = page.getByLabel("Who will you manage?");
    await draw.last().click();
    await expect(manager).toHaveValue(/^club:/);
    const selected = await manager.inputValue();
    await page.reload();
    await expect(manager).toHaveValue(selected);

    await button(page, "Format").click();
    await expect(size).toHaveAttribute("aria-pressed", "true");
    if (hasTouch) await size.tap();
    else await size.press("Space");
    await next.click();
    await expect(source).toHaveAttribute("aria-pressed", "true");
    await expect(owned).toHaveAttribute("aria-pressed", "true");
    if (hasTouch) await source.tap();
    else await source.press("Space");
    await next.click();
    await expect(draw).toHaveText(order);
    await next.click();
    await expect(manager).toHaveValue(selected);
    await expect(draw.last()).toHaveAttribute("aria-pressed", "true");
  },
);
