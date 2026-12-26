import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test(
  "frozen league card, roster navigation, stats and career",
  { tag: "@accessibility" },
  async ({ page: p }, info) => {
    test.setTimeout(160000);
    const btn = (name: string) => p.getByRole("button", { name, exact: true }).first();
    const card = p.getByRole("article", { name: "Player card" });
    await p.goto("/leagues/new");
    await btn("Next").click();
    await btn("Next").click();
    await btn("Create League").click();
    await btn("Simulate today's games").click();
    await expect(p.getByText("Today · Day 2", { exact: true })).toBeVisible({ timeout: 94000 });
    await expect(p.getByRole("dialog")).toHaveCount(0, { timeout: 95000 });
    const club = p.locator(".season-standings tbody button").first();
    await club.click();
    await expect(p.getByRole("heading", { name: "Skating" })).toBeVisible();
    const path = p.url();
    const cells = p.locator("main table tbody button");
    const firstName = await cells.first().innerText();
    await cells.first().click();
    await expect(card.getByRole("heading", { level: 1 })).toHaveText(firstName);
    await expect(card.getByText("Did you know?")).toBeVisible();
    const skating = card.getByRole("table", { name: "Skating by season" });
    await expect(skating.getByRole("button", { name: "Career · Regular season" })).toBeVisible();
    await expect(skating.getByRole("columnheader", { name: "Goals", exact: true })).toHaveText("G");
    await expect(btn("Previous player")).toBeDisabled();
    await expect(skating.getByRole("button", { name: /Season 1/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await p.screenshot({ path: test.info().outputPath(info.project.name + "-card.png") });
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect
      .soft(result.violations.map((v) => [v.id, v.nodes[0].failureSummary, v.nodes[0].target]))
      .toEqual([]);
    await btn("Next player").press("Enter");
    await expect(card.getByRole("heading", { level: 1 })).not.toHaveText(firstName);
    await p.goBack();
    await expect(p).toHaveURL(path);
    await p.locator("main table").nth(1).locator("tbody button").first().click();
    await expect(card.getByText(/Goaltender · Catches/)).toBeVisible();
    const goalies = card.getByRole("table", { name: "Goaltending by season" });
    const saves = goalies.getByRole("columnheader", { name: "Save percentage" });
    await expect(saves).toBeVisible();
    await expect(saves).toHaveText("SV%");
    await btn("Playoffs").click();
    await expect(card.getByText(/No ice time/)).toBeVisible();
    await expect(card.getByText(/^Also in /)).not.toBeVisible();
    await btn("Regular season").click();
    await p
      .locator("main .card-controls")
      .getByRole("button", { name: "Career stats", exact: true })
      .click();
    await expect(p).toHaveURL(/stats\/players/);
    await expect(card).toBeVisible();
    await p.setViewportSize({ width: 320, height: 740 });
    await p.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1);
  },
);
