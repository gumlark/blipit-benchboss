import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const fits = async (page: Page) => {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
};

test("studio opens once on home, Escape dismisses without opening a game", async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "Skip intro")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button(page, "Skip intro")).toHaveCount(0);
  await expect(button(page, "New Exhibition Game")).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await fits(page);
  await page.reload();
  await expect(button(page, "New Exhibition Game")).toBeVisible();
  await expect(button(page, "Skip intro")).toHaveCount(0);
});

test("deep links and reduced motion skip the studio", async ({ page }) => {
  await page.goto("/help");
  await expect(page.getByRole("searchbox")).toBeVisible();
  await expect(button(page, "Skip intro")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(button(page, "New Exhibition Game")).toBeVisible();
  await expect(button(page, "Skip intro")).toHaveCount(0);
});

test("setup keeps the selected goalie with a swapped club, protects same club and empty seeds", async ({
  page,
}) => {
  await page.goto("/exhibition/new");
  const away = page.getByLabel("Away club");
  const home = page.getByLabel("Home club");
  const goalies = page.getByLabel("Starting goalie");
  for (const side of ["Home", "Away"])
    await expect(
      page
        .getByRole("group", { name: new RegExp("^" + side + " lineup") })
        .getByRole("combobox", { name: "Starting goalie" }),
    ).toHaveCount(1);
  const seed = page.getByRole("textbox", { name: /Game seed/ });
  const launch = button(page, "Drop the puck");
  await expect(page.getByRole("radio", { name: "3D", exact: true })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Watch only" })).toBeChecked();
  const [first, last] = await Promise.all([away.inputValue(), home.inputValue()]);
  expect(first).not.toBe(last);
  await goalies.first().selectOption("19");
  await button(page, "Swap home and away").click();
  await expect(home).toHaveValue(first);
  await expect(away).toHaveValue(last);
  await expect(goalies.last()).toHaveValue("19");
  await home.selectOption(last);
  await expect(page.getByRole("alert")).toContainText("different");
  await expect(launch).toBeDisabled();
  await home.selectOption(first);
  const original = await seed.inputValue();
  await button(page, "New seed").click();
  await expect(seed).not.toHaveValue(original);
  await seed.clear();
  await expect(launch).toBeDisabled();
  await seed.fill("audit-seed");
  await expect(launch).toBeEnabled();
  await expect(page).toHaveURL(/exhibition\/new$/);
  await fits(page);
});

test("all help topics open, announce their title and return to the directory", async ({ page }) => {
  await page.goto("/help");
  const main = page.getByRole("main");
  const topics = main.locator(".topic-card a");
  await expect(topics).toHaveCount(16);
  const titles = new Set<string>();
  for (let i = 0; i < 16; i++) {
    await topics.nth(i).click();
    const heading = main.getByRole("heading", { level: 1 });
    await expect(heading).toHaveCount(1);
    const title = (await heading.textContent())?.trim();
    expect(title).toBeTruthy();
    await expect(page).toHaveTitle(title + " · BlipIt Bench Boss Hockey Beta");
    titles.add(title!);
    await fits(page);
    await main.getByRole("link", { name: "All topics" }).click();
    await expect(page).toHaveURL(/\/help$/);
  }
  expect(titles.size).toBe(16);
});

test("broadcast settings persist independent channel edits without touching match state", async ({
  page,
}) => {
  await page.goto("/exhibition/new");
  await page.getByRole("radio", { name: "Radio" }).check();
  await button(page, "Drop the puck").click();
  await expect(page.getByText("Ice Radio")).toBeVisible();
  await button(page, "Pause").click();
  const clock = await page.locator(".time b").innerText();
  await button(page, "Broadcast settings").click();
  const dialog = page.getByRole("dialog");
  const voice = dialog.getByRole("slider", { name: "voice volume" });
  await voice.press("End");
  await voice.press("ArrowLeft");
  const before = await voice.inputValue();
  const levels = ["crowd", "effects", "music", "pa", "chime"];
  for (const channel of levels) {
    const slider = dialog.getByRole("slider", { name: channel + " volume" });
    await slider.press("Home");
    await expect(slider).toHaveValue("0");
  }
  await expect(voice).toHaveValue(before);
  const captions = dialog.getByLabel("Captions", { exact: true });
  await expect(captions).toBeChecked();
  await captions.uncheck();
  await dialog.getByLabel("Graphics quality").selectOption("Low");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".time b")).toHaveText(clock);
  const mute = button(page, "Mute voices");
  await mute.press("Enter");
  await expect(mute).toHaveAttribute("aria-pressed", "true");
  await mute.press("Enter");
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await button(page, "Broadcast settings").click();
  await expect(voice).toHaveValue(before);
  await page.keyboard.press("Escape");
  await page.reload();
  await button(page, "Broadcast settings").click();
  for (const channel of levels)
    await expect(dialog.getByRole("slider", { name: channel + " volume" })).toHaveValue("0");
  await expect(voice).toHaveValue(before);
  await expect(captions).not.toBeChecked();
  await expect(dialog.getByLabel("Graphics quality")).toHaveValue("Low");
  await fits(page);
});
