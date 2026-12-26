import { test, expect, type Page } from "@playwright/test";

const pageButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const fits = async (page: Page) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};
const lineup = (page: Page) => page.locator(".club-open");
const grips = (page: Page) => page.locator(".club-grip");
const editName = "Crystal Lanterns";

test("custom skater, missing spots only, swappable lines, frozen ratings and assignments", async ({
  page,
}) => {
  const click = async (name: string) => pageButton(page, name).click();
  await page.goto("/teams");
  await click("Create new team");
  await page.getByLabel("Team name", { exact: true }).fill(editName);
  await expect(page.getByLabel("Short name")).toHaveValue("CL");
  await page.getByLabel("City (optional)").fill("Riverbank");
  await click("Next");
  await expect(pageButton(page, "Jersey")).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Team name", { exact: true })).toHaveValue(editName);
  await click("Next");
  await click("Main color #8948ae");
  await click("Jersey");
  await page.getByLabel("Stripes").selectOption("Single");
  await click("Crest");
  await click("Pine");
  await fits(page);
  await click("Next");
  await click("Add player");
  await page.getByLabel("Player name").fill("Ira Moon");
  await page.getByLabel("Number", { exact: true }).fill("0");
  await page.getByLabel("Shoots").selectOption("L");
  await click("Face");
  await click("Face 3");
  await click("Body");
  await click("Increase Height");
  await click("Gear");
  await click("Stick tape #9edff9");
  await click("Ratings");
  const shot = page.getByRole("slider", { name: "shot", exact: true });
  await shot.press("ArrowLeft");
  const value = await shot.inputValue();
  await fits(page);
  await click("Done");
  await click("Fill them for me");
  await expect(lineup(page)).toHaveCount(23);
  await expect(lineup(page).first()).toContainText("Ira Moon");
  await grips(page).first().press("Space");
  await grips(page).first().press("ArrowDown");
  await expect(grips(page).nth(1)).toBeFocused();
  await grips(page).nth(1).press("Space");
  await expect(lineup(page).nth(1)).toContainText("Ira Moon");
  await grips(page).nth(1).click();
  await grips(page).nth(18).click();
  await expect(page.getByRole("status").filter({ hasText: /goalies/i })).toBeVisible();
  await expect(lineup(page).nth(1)).toContainText("Ira Moon");
  await click("Special units");
  await page.getByLabel("Starting goalie").selectOption("19");
  await page.getByLabel("Power play 1", { exact: true }).selectOption("1");
  await expect(page.getByLabel("Power play 2", { exact: true })).toHaveValue("0");
  await fits(page);
  await click("Save team");
  await expect(pageButton(page, "Open " + editName)).toBeVisible();
  await page.reload();
  await click("Open " + editName);
  await click("Next");
  await expect(pageButton(page, "Main color #8948ae")).toHaveAttribute("aria-pressed", "true");
  await click("Next");
  await expect(lineup(page).nth(1)).toContainText("Ira Moon");
  await click("Special units");
  await expect(page.getByLabel("Starting goalie")).toHaveValue("19");
  await click("Lineup");
  await lineup(page).nth(1).click();
  await expect(page.getByLabel("Number", { exact: true })).toHaveValue("0");
  await click("Ratings");
  await expect(shot).toBeDisabled();
  await expect(shot).toHaveValue(value);
  await click("Info");
  await page.getByLabel("Player name").fill("Ira North");
  await click("Done");
  await click("Save team");
  await click("Open " + editName);
  await click("Next");
  await click("Next");
  await expect(lineup(page).nth(1)).toContainText("Ira North");
  await fits(page);
});

test("editor restores drafts, links validation errors, protects cancel and team deletion", async ({
  page,
}) => {
  const click = async (name: string) => pageButton(page, name).click();
  await page.goto("/teams/new");
  await page.getByLabel("Team name", { exact: true }).fill(editName);
  await page.reload();
  await expect(page.getByLabel("Team name", { exact: true })).toHaveValue(editName);
  await click("Make the whole team for me");
  await page.getByLabel("Short name").fill("");
  await click("Save team");
  await page.getByRole("button", { name: /two or three letters/i }).click();
  await expect(page.getByLabel("Short name")).toBeFocused();
  await page.getByLabel("Short name").fill("CRL");
  await click("Save team");
  await click("Open " + editName);
  await page.getByLabel("Team name", { exact: true }).fill("Throwaway");
  await click("Cancel");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByLabel("Team name", { exact: true })).toHaveValue("Throwaway");
  await click("Cancel");
  await click("Discard changes");
  await click("Delete " + editName);
  await click("Delete team");
  await expect(pageButton(page, "Open " + editName)).toHaveCount(0);
});

test("drag a forward into scratches and restore with undo, or use tap in compact view", async ({
  page,
}) => {
  await page.goto("/teams/new");
  await pageButton(page, "Make the whole team for me").click();
  await pageButton(page, "Review 23 players").click();
  const person = await lineup(page).nth(0).getAttribute("data-person");
  if ((page.viewportSize()?.width ?? 0) > 850)
    await grips(page).first().dragTo(lineup(page).nth(3));
  else {
    await grips(page).first().click();
    await lineup(page).nth(3).click();
  }
  await expect(lineup(page).nth(3)).toHaveAttribute("data-person", person!);
  await pageButton(page, "Undo").click();
  await expect(lineup(page).first()).toHaveAttribute("data-person", person!);
  await grips(page).first().click();
  await lineup(page).nth(20).click();
  await expect(lineup(page).nth(20)).toHaveAttribute("data-person", person!);
  await expect(pageButton(page, "Redo")).toBeDisabled();
});
