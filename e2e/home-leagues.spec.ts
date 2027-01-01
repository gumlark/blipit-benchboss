import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const games = (page: Page) =>
  page.getByRole("region", { name: "Games in progress" }).getByRole("button");
const shortcuts = (page: Page) =>
  page.getByRole("list", { name: "Your leagues" }).getByRole("button");

async function home(page: Page) {
  await page
    .getByRole("banner")
    .getByRole("link", { name: "BlipIt Bench Boss Hockey Home · Beta", exact: true })
    .click();
  await expect(button(page, "New Exhibition Game")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
}

async function createLeague(page: Page, name: string) {
  await button(page, "Next").click();
  await page.getByText("Advanced options", { exact: true }).click();
  await page.getByLabel("Master seed", { exact: true }).fill("home-" + name);
  await button(page, "Next").click();
  await page.getByLabel("League name").fill(name);
  await button(page, "Create League").click();
  await expect(button(page, "Watch").first()).toBeVisible();
  return page.url();
}

async function pause(page: Page, label?: string) {
  await button(page, "Drop the puck").click();
  await button(page, "Classic").click();
  await button(page, "Pause").click();
  await expect(button(page, "Resume")).toBeVisible();
  if (label) {
    await button(page, "Save game").click();
    await page.getByLabel("Save name").fill(label);
    await button(page, "Save").click();
    await expect(page.getByText("Saved on this device.")).toBeVisible();
  }
  const url = page.url();
  await home(page);
  return url;
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(button(page, "Start a League")).toBeVisible();
});

test("one new league takes priority and remains reachable after an offline reload", async ({
  page,
  context,
}) => {
  await expect(shortcuts(page)).toHaveCount(0);
  await expect(games(page)).toHaveCount(0);
  const start = button(page, "Start a League");
  await start.focus();
  await page.keyboard.press("Tab");
  await expect(button(page, "New Exhibition Game")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(start).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/leagues\/new$/);
  const url = await createLeague(page, "Frostline");
  await home(page);
  const solo = page.getByRole("button", { name: /^Continue Frostline\b/ });
  await expect(start).toHaveCount(0);
  await expect(solo).toContainText("Day 1 of 14");
  await expect(shortcuts(page)).toHaveCount(0);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(solo).toBeVisible();
  await context.setOffline(true);
  try {
    await page.reload();
    await solo.click();
    await expect(page).toHaveURL(url);
    await expect(button(page, "Watch").first()).toBeVisible();
    await home(page);
    await button(page, "New Exhibition Game").click();
    await expect(page).toHaveURL(/\/exhibition\/new$/);
    await expect(button(page, "Drop the puck")).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test("multiple leagues keep the full index and up to three individual shortcuts", async ({
  page,
}) => {
  await button(page, "Start a League").click();
  const leagues = new Map<string, string>();
  for (const name of ["Harbour", "Glacier", "Copper", "Hilltop"]) {
    if (leagues.size) {
      await page.getByRole("banner").getByRole("link", { name: "Leagues" }).click();
      await button(page, "Start a new league").click();
    }
    leagues.set(name, await createLeague(page, name));
    await home(page);
    if (leagues.size > 1) {
      await expect(button(page, "Your Leagues (" + leagues.size + ")")).toBeVisible();
      await expect(shortcuts(page)).toHaveCount(Math.min(leagues.size, 3));
    }
  }
  const link = shortcuts(page).first();
  await expect(link).toContainText("Day 1 of 14");
  const title = await link.innerText();
  const chosen = [...leagues.keys()].find((key) => title.includes(key));
  expect(chosen).toBeTruthy();
  await link.click();
  await expect(page).toHaveURL(leagues.get(chosen!)!);
  await home(page);
  await button(page, "Your Leagues (4)").click();
  await expect(page).toHaveURL(/\/leagues$/);
  for (const league of leagues.keys())
    await expect(page.getByText(league, { exact: true })).toBeVisible();
});

test("two live leagues and the newest exhibition open their own saves and scores", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await button(page, "Start a League").click();
  const urls = new Map<string, string>();
  for (const name of ["Coastal", "Prairie"]) {
    if (urls.size) {
      await page.getByRole("banner").getByRole("link", { name: "Leagues" }).click();
      await button(page, "Start a new league").click();
    }
    await createLeague(page, name);
    await button(page, "Watch").first().click();
    urls.set(name, await pause(page));
  }
  await expect(shortcuts(page).first()).toContainText("Continue Prairie");
  for (const seed of ["first", "second"]) {
    await button(page, "New Exhibition Game").click();
    await page.getByLabel("Game seed").fill(seed);
    urls.set("Exhibition", await pause(page, "Friendly " + seed));
  }
  await page.reload();
  await expect(games(page)).toHaveCount(3);
  await expect(games(page).filter({ hasText: "Exhibition" })).toHaveCount(1);
  await expect(games(page).filter({ hasText: "Exhibition" })).toContainText("Friendly second");
  for (const [league, url] of urls) {
    const game = games(page).filter({ hasText: league + " ·" });
    await expect(game).toHaveCount(1);
    await expect(game).toHaveAccessibleName(/\bResume$/);
    const score = await game.locator("b").innerText();
    expect(score).toMatch(/\d+ – \d+/);
    await game.click();
    await expect(page).toHaveURL(url);
    await expect(page.locator(".bug")).toBeVisible();
    for (const abbr of score.split(" ").filter((part) => /^[A-Z]{2,4}$/.test(part))) {
      await expect(page.locator(".bug")).toContainText(abbr);
    }
    await home(page);
  }
  expect(errors).toEqual([]);
});
