import { test, expect, type Page } from "@playwright/test";

const pageButton = (page: Page, name: string) =>
  [
    "Jersey",
    "Crest",
    "Face",
    "Body",
    "Gear",
    "Ratings",
    "Info",
    "Lineup",
    "Special units",
  ].includes(name)
    ? page.getByRole("tab", { name, exact: true })
    : page.getByRole("button", { name, exact: true });
const swatch = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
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
  await swatch(page, "Main color Violet #8948ae").check();
  await click("Jersey");
  await click("Stripes Single");
  await click("Crest");
  await click("Pine");
  await fits(page);
  await click("Next");
  await click("Add player");
  await page.getByLabel("Player name").fill("Ira Moon");
  await page.getByLabel("Number", { exact: true }).fill("0");
  await page
    .getByRole("radiogroup", { name: "Shoots" })
    .getByRole("radio", { name: "Left" })
    .check();
  await click("Face");
  await page.getByRole("button", { name: /^Face 3\./ }).click();
  await click("Body");
  await click("Increase Height");
  await click("Gear");
  await swatch(page, "Stick tape Sky blue #9edff9").check();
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
  await expect(pageButton(page, "Open Riverbank " + editName)).toBeVisible();
  await page.reload();
  await click("Open Riverbank " + editName);
  await click("Look");
  await expect(swatch(page, "Main color Violet #8948ae")).toBeChecked();
  await click("Players");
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
  await click("Open Riverbank " + editName);
  await click("Look");
  await click("Players");
  await expect(lineup(page).nth(1)).toContainText("Ira North");
  await fits(page);
});

test(
  "editor restores drafts, links validation errors, protects cancel and team deletion",
  { tag: "@accessibility" },
  async ({ page }) => {
    const click = async (name: string) => pageButton(page, name).click();
    await page.goto("/teams/new");
    await page.getByLabel("Team name", { exact: true }).fill(editName);
    await page.reload();
    await expect(page.getByLabel("Team name", { exact: true })).toHaveValue(editName);
    await click("Make the whole team for me");
    const name = page.getByLabel("Team name", { exact: true });
    const abbr = page.getByLabel("Short name", { exact: true });
    await name.fill("");
    await abbr.fill("X");
    await click("Save team");
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAccessibleDescription("Choose a unique team name.");
    await expect(abbr).toHaveAttribute("aria-invalid", "true");
    await expect(abbr).toHaveAccessibleDescription(
      "Use two or three letters for the abbreviation.",
    );
    await page.getByRole("button", { name: /unique team name/i }).click();
    await expect(name).toBeFocused();
    await name.fill(editName);
    await expect(name).not.toHaveAttribute("aria-invalid", "true");
    await page.getByRole("button", { name: /two or three letters/i }).click();
    await expect(abbr).toBeFocused();
    await abbr.fill("CRL");
    await expect(abbr).not.toHaveAttribute("aria-invalid", "true");
    const city = await page.getByLabel("City (optional)").inputValue();
    expect(city).not.toBe("");
    const identity = "Open " + city + " " + editName;
    await click("Save team");
    await click(identity);
    await page.getByLabel("Team name", { exact: true }).fill("Throwaway");
    await click("Cancel");
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(page.getByLabel("Team name", { exact: true })).toHaveValue("Throwaway");
    await click("Cancel");
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Discard changes", exact: true })
      .press("Enter");
    await click("Delete " + editName);
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete team", exact: true })
      .press("Enter");
    await expect(pageButton(page, identity)).toHaveCount(0);
  },
);

test("failed storage keeps the draft editable and a retry persists before returning", async ({
  page,
}) => {
  await page.goto("/teams/new");
  const name = page.getByLabel("Team name", { exact: true });
  await name.fill("Shoreline Owls");
  await page.getByLabel("City (optional)").fill("Mill Valley");
  await pageButton(page, "Make the whole team for me").click();
  // Block writes in this tab only after the initial library has opened.
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (args[0]?.id === "teams")
        throw new DOMException("Browser storage is full.", "QuotaExceededError");
      return Reflect.apply(original, this, args);
    };
  });
  await pageButton(page, "Save team").click();
  const failure = page.getByRole("alert").filter({ hasText: /draft remains open/i });
  await expect(failure).toBeVisible();
  await expect(failure).toBeFocused();
  await expect(page).toHaveURL(/\/teams\/new$/);
  await name.fill("Silver Owls");
  await page.reload();
  await expect(name).toHaveValue("Silver Owls");
  await pageButton(page, "Save team").click();
  await expect(page).toHaveURL(/\/teams$/);
  await page.reload();
  await expect(pageButton(page, "Open Mill Valley Silver Owls")).toBeVisible();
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

test("custom kits, keyboard tabs and manual changes survive reload and undo", async ({ page }) => {
  test.slow();
  const click = (name: string) => pageButton(page, name).click();
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  await page.goto("/teams/new");
  await page.getByLabel("Team name", { exact: true }).fill("Sunbeam Falcons");
  await click("Make the whole team for me");
  const city = await page.getByLabel("City (optional)").inputValue();
  const saved = pageButton(page, "Open " + city + " Sunbeam Falcons");
  await click("Next");
  await tab("Colors").click();
  await tab("Colors").press("End");
  await expect(tab("Crest")).toBeFocused();
  await tab("Crest").press("ArrowRight");
  await expect(tab("Colors")).toHaveAttribute("aria-selected", "true");
  await tab("Colors").press("ArrowRight");
  await click("Front Number");
  await click("Sleeves Shoulders");
  await click("Stripes Plain");
  await expect(tab("Jersey")).toHaveAttribute("aria-description", "Changed");
  await click("Use automatic jersey");
  await expect(pageButton(page, "Front Crest")).toHaveAttribute("aria-pressed", "true");
  await click("Undo");
  await expect(pageButton(page, "Front Number")).toHaveAttribute("aria-pressed", "true");
  await click("Next");
  await lineup(page).nth(0).click();
  await tab("Info").click();
  await tab("Info").press("ArrowRight");
  await expect(tab("Face")).toBeFocused();
  const faces = page.getByRole("group", { name: "Face", exact: true }).getByRole("button");
  await expect(faces).toHaveCount(30);
  await expect(page.locator(".club-worn").first()).toBeVisible();
  const last = faces.last();
  await last.click();
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await click("New face");
  await expect(last).toHaveAttribute("aria-pressed", "false");
  await click("Undo");
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await click("Body");
  await page.getByRole("slider", { name: "Muscle", exact: true }).press("End");
  await click("Gear");
  await click("Gloves");
  await swatch(page, "Gloves color Gold #f3b933").check();
  const gold = swatch(page, "Gloves color Gold #f3b933");
  const bounds = await gold.boundingBox();
  expect(Math.min(bounds!.width, bounds!.height)).toBeGreaterThanOrEqual(44);
  expect((await gold.locator("+ span").boundingBox())?.width).toBeGreaterThan(20);
  await click("Copy gear");
  const window = page.getByRole("dialog");
  await window.getByRole("button", { name: "Goalies" }).click();
  await window.getByRole("button", { name: "Copy to 2 players" }).click();
  await click("Done");
  await lineup(page).nth(18).click();
  await click("Gear");
  await expect(page.getByLabel("Helmet visor")).toHaveCount(0);
  await expect(pageButton(page, "Mask")).toBeVisible();
  await click("Gloves");
  await expect(swatch(page, "Gloves color Gold #f3b933")).toBeChecked();
  await click("Pads");
  await swatch(page, "Pads color Violet #8948ae").check();
  await click("Reset gear");
  await expect(pageButton(page, "Using team default")).toBeDisabled();
  await fits(page);
  await click("Done");
  await click("New looks");
  await window.getByRole("button", { name: "Defense" }).click();
  await window.getByRole("button", { name: "Bodies" }).click();
  await window.getByRole("button", { name: "Change 6 players" }).click();
  await expect(page.getByText("Updated looks for 6 players.")).toBeVisible();
  await click("Save team");
  await expect(saved).toBeVisible();
  await expect(page.getByText(/Could not save/)).toHaveCount(0);
  await page.reload();
  await expect(saved).toBeVisible();
  await saved.click();
  await click("Look");
  await click("Jersey");
  for (const button of ["Front Number", "Sleeves Shoulders", "Stripes Plain"])
    await expect(pageButton(page, button)).toHaveAttribute("aria-pressed", "true");
  await click("Players");
  await lineup(page).first().click();
  await click("Face");
  await expect(last).toHaveAttribute("aria-pressed", "true");
  await click("Body");
  const muscle = page.getByRole("slider", { name: "Muscle", exact: true });
  await expect(muscle).toHaveValue("5");
  await muscle.press("Home");
  await click("Restore opening look");
  await expect(muscle).toHaveValue("5");
  await fits(page);
});

test("fallback still shows the chosen jersey and number without a renderer", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        return kind.startsWith("webgl") ? null : Reflect.apply(original, this, [kind, ...args]);
      },
    });
  });
  await page.goto("/teams/new");
  await pageButton(page, "Make the whole team for me").click();
  await pageButton(page, "Next").click();
  await pageButton(page, "Jersey").click();
  await pageButton(page, "Front Number").click();
  await expect(page.locator(".club-view .club-drawing text")).toHaveCount(2);
  await pageButton(page, "Road").click();
  await expect(pageButton(page, "Road")).toHaveAttribute("aria-pressed", "true");
  await pageButton(page, "Next").click();
  await lineup(page).nth(18).click();
  await expect(page.locator(".club-view .club-drawing")).toBeVisible();
  await pageButton(page, "Gear").click();
  await expect(pageButton(page, "Pads")).toBeVisible();
  await fits(page);
});
