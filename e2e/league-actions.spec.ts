import { expect, test } from "@playwright/test";
test(
  "league actions stay reachable and discarding a draft is reversible until confirmation",
  { tag: "@accessibility" },
  async ({ page }) => {
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/leagues/new");
    await expect(
      page.getByRole("heading", { name: "Start a league · 1 of 3", exact: true }),
    ).toBeFocused();
    await button("16 teams").click();
    for (let i = 0; i < 3; i++) {
      await expect(button("Next")).toBeInViewport({ ratio: 1 });
      await button("Next").click();
      await expect(
        page.getByRole("heading", { name: "Start a league · " + (i + 2) + " of 4", exact: true }),
      ).toBeFocused();
    }
    const create = button("Create League");
    await expect(create).toBeInViewport({ ratio: 1 });
    const lastClub = page.locator(".alignment-club").last();
    await expect(lastClub).toBeInViewport({ ratio: 1 });
    const manager = page.getByLabel("Who will you manage?");
    await expect(manager.locator("option:checked")).toHaveText("Watch only");
    await manager.selectOption({ index: 2 });
    await expect(page.locator('.alignment-club[aria-pressed="true"]')).toHaveCount(1);
    await manager.selectOption("watch");
    await expect(page.locator('.alignment-club[aria-pressed="true"]')).toHaveCount(0);
    await page.getByLabel("League name").fill("Rink test");
    const discard = button("Discard draft");
    await discard.press("Enter");
    await expect(button("Cancel")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(discard).toBeFocused();
    await page.reload();
    await expect(page.getByLabel("League name")).toHaveValue("Rink test");
    await discard.click();
    // Core ignores an accidental second tap in the opening gesture.
    await expect(button("Cancel")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button("Discard setup")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/leagues$/);
    await page.goto("/leagues/new");
    await expect(button("8 teams")).toHaveAttribute("aria-pressed", "true");
  },
);
