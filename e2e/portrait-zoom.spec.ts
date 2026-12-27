import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

// Sample the composited WebGL image. The middle excludes buttons, labels and
// focus rings, so changing a control alone cannot fake a change of pose.
async function pixels(canvas: Locator) {
  const page = canvas.page();
  const box = (await canvas.boundingBox())!;
  const clip = {
    x: Math.round(box.x + box.width / 4),
    y: Math.round(box.y + box.height / 4),
    width: Math.round(box.width / 2),
    height: Math.round(box.height / 2),
  };
  const png = await page.screenshot({ clip, scale: "css" });
  return page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const sample = document.createElement("canvas");
    sample.width = sample.height = 32;
    const context = sample.getContext("2d")!;
    context.drawImage(image, 0, 0, 32, 32);
    image.close();
    return Array.from(context.getImageData(0, 0, 32, 32).data);
  }, png.toString("base64"));
}

async function exercise(page: Page, hasTouch: boolean) {
  const canvas = page.getByRole("img", { name: "Uniform preview", exact: true });
  const close = button(page, "Zoom in on face");
  const full = button(page, "Show full uniform");
  const controls = page.getByRole("group", { name: "Preview controls" });
  const reset = button(page, "Reset view");
  const tap = async (target: Locator) => (hasTouch ? target.tap() : target.click());
  await expect(controls.getByRole("button")).toHaveCount(6);
  expect(
    await controls.getByRole("button").evaluateAll((buttons) =>
      buttons.every((button) => {
        const r = button.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44;
      }),
    ),
  ).toBe(true);
  await expect(canvas).toBeInViewport({ ratio: 1 });
  await expect(canvas).toHaveAccessibleDescription(
    /left and right to turn.*plus and minus to zoom.*Home resets/,
  );
  await expect(canvas).toHaveAttribute("tabindex", "0");
  const difference = (before: number[]) =>
    expect.poll(async () => {
      const after = await pixels(canvas);
      return after.reduce((sum, v, i) => sum + Math.abs(v - before[i]), 0) / after.length;
    });

  // Wait for the uniform to render before capturing its neutral view.
  await expect
    .poll(async () => {
      const colors = await pixels(canvas);
      return new Set(colors).size;
    })
    .toBeGreaterThan(60);
  const neutral = await pixels(canvas);
  await button(page, "Turn right").press("Enter");
  await difference(neutral).toBeGreaterThan(2);
  const turned = await pixels(canvas);
  await close.press("Enter");
  await expect(full).toBeFocused();
  await difference(turned).toBeGreaterThan(6);
  await page.keyboard.press("Tab");
  await expect(reset).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveCSS("outline-style", "solid");
  // The portrait clips its contents, including an outside outline.
  await expect(canvas).toHaveCSS("outline-offset", /^-/);
  const face = await pixels(canvas);
  await page.keyboard.press("Shift+=");
  await difference(face).toBeGreaterThan(2);
  await page.keyboard.press("-");
  await difference(face).toBeLessThan(1.5);
  await page.keyboard.press("ArrowLeft");
  await difference(face).toBeGreaterThan(2);
  await page.keyboard.press("ArrowRight");
  await difference(face).toBeLessThan(1.5);
  await page.keyboard.press("Shift+=");
  await page.keyboard.press("Home");
  await expect(close).toBeVisible();
  await expect(canvas).toBeFocused();
  await difference(neutral).toBeLessThan(1.5);

  // Switching back via the button must also clear a manually zoomed lens.
  await tap(close);
  await difference(neutral).toBeGreaterThan(6);
  const front = await pixels(canvas);
  await tap(button(page, "Zoom in"));
  await difference(front).toBeGreaterThan(2);
  await tap(button(page, "Zoom out"));
  await difference(front).toBeLessThan(1.5);
  await tap(button(page, "Zoom in"));
  await difference(front).toBeGreaterThan(2);
  await tap(full);
  await difference(neutral).toBeLessThan(1.5);
  await tap(button(page, "Turn left"));
  await difference(neutral).toBeGreaterThan(2);
  await tap(reset);
  await difference(neutral).toBeLessThan(1.5);
  const { violations } = await new AxeBuilder({ page })
    .include(".club-view")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations).toEqual([]);
}

test("team and player portraits zoom, turn and reset without losing unsaved edits @accessibility", async ({
  page,
  hasTouch,
}) => {
  test.setTimeout(150000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/teams");
  await button(page, "Open Stonehaven Summit").click();
  const team = page.getByLabel("Team name", { exact: true });
  const player = page.getByLabel("Player name", { exact: true });
  await team.fill("Seaside Lions");
  await exercise(page, hasTouch);
  await expect(team).toHaveValue("Seaside Lions");
  await button(page, "Players").click();
  await page.locator(".club-open").first().click();
  await player.fill("Aspen Turner");
  await exercise(page, hasTouch);
  await expect(player).toHaveValue("Aspen Turner");
  await button(page, "Done").click();
  await button(page, "Name").click();
  await expect(team).toHaveValue("Seaside Lions");
  await button(page, "Players").click();
  await page.locator(".club-open").first().click();
  await expect(player).toHaveValue("Aspen Turner");
});
