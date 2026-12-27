import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test(
  "find a saved team, return to its page and open an exhibition with that club",
  { tag: "@accessibility" },
  async ({ page }) => {
    test.setTimeout(140000);
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/leagues/new");
    await button("Next").click();
    await button("Next").click();
    await button("Create League").click();
    await expect(button("Watch").first()).toBeVisible();
    await page.goto("/teams");
    const cards = page.getByRole("article");
    const pages = page.getByRole("navigation", { name: "Team pages" });
    const previous = pages.getByRole("button", { name: "Previous" });
    const next = pages.getByRole("button", { name: "Next" });
    const search = page.getByRole("searchbox", { name: "Find a team" });
    await expect(cards).toHaveCount(8);
    await expect(cards.filter({ hasText: "In season" })).toHaveCount(8);
    await expect(previous).toBeDisabled();
    await next.press("Enter");
    await expect(previous).toBeFocused();
    await expect(next).toBeDisabled();
    await expect(cards).toHaveCount(2);
    const edit = cards.first().getByRole("button", { name: "Edit", exact: true });
    await edit.press("Enter");
    await button("Cancel").press("Enter");
    await expect(pages).toContainText("2 of 2");
    await expect(edit).toBeFocused();
    await previous.press("Enter");
    await expect(next).toBeFocused();
    await search.fill("no qualifying club");
    await expect(cards).toHaveCount(0);
    await expect(page.getByText(/No matching teams/)).toBeVisible();
    await expect(pages).toHaveCount(0);
    await button("Create new team").click();
    await page.getByLabel("Team name", { exact: true }).fill("Lantern Owls");
    await page.getByLabel("City (optional)").fill("Larkspur");
    await page.getByLabel("Short name").fill("QZX");
    await button("Make the whole team for me").click();
    await button("Save team").click();
    await expect(page.getByText("Larkspur Lantern Owls is saved.")).toBeFocused();
    await expect(search).toHaveValue("");
    await expect(pages).toContainText("1 of 2");
    for (const phrase of [" larkSPUR ", "lantern owls", "qzx"]) {
      await search.fill(phrase);
      await expect(cards).toHaveCount(1);
      await expect(button("Open Larkspur Lantern Owls")).toBeVisible();
      await expect(pages).toHaveCount(0);
    }
    await search.clear();
    await expect(cards).toHaveCount(8);
    const scan = await new AxeBuilder({ page })
      .include(".club-page")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
    await button("Play a game").press("Enter");
    const away = page.getByRole("combobox", { name: "Away club" });
    const home = page.getByRole("combobox", { name: "Home club" });
    await expect(away.locator("option:checked")).toHaveText("Larkspur Lantern Owls");
    const selected = new URL(page.url()).searchParams.get("team");
    expect(selected).toBe(await away.inputValue());
    expect(selected).not.toBe(await home.inputValue());
    await page.reload();
    await expect(away.locator("option:checked")).toHaveText("Larkspur Lantern Owls");
    await expect(button("Drop the puck")).toBeEnabled();
  },
);
