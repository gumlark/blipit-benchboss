import { expect, test } from "@playwright/test";
test(
  "A first broadcast opens in 3D with captions and respects the next choice",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const view = (name: string) => page.getByRole("radio", { name, exact: true });
    const settings = page
      .getByTestId("broadcast-transport")
      .getByRole("button", { name: "Broadcast settings" });
    const captions = page
      .getByRole("region", { name: "Broadcast settings" })
      .getByLabel("Captions", { exact: true });
    await page.goto("/exhibition/new");
    await expect(view("3D")).toBeChecked();
    await button("Drop the puck").press("Enter");
    await expect(page.locator(".arena canvas").first()).toBeVisible({ timeout: 60000 });
    await settings.press("Enter");
    await expect(captions).toBeChecked();
    await captions.press("Space");
    await expect(captions).not.toBeChecked();
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    await button("Classic").press("Enter");
    await expect(button("Classic")).toHaveAttribute("aria-pressed", "true");
    await page.goto("/exhibition/new");
    await expect(view("Classic")).toBeChecked();
    await view("3D").check();
    await button("Drop the puck").click();
    await settings.press("Enter");
    await expect(captions).not.toBeChecked();
  },
);
