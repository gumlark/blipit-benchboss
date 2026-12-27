import { test, expect, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const fixture = (page: Page, i: number) => page.locator(".season-fixture").nth(i);
const initial = "December Cup";

test("two new leagues cannot enroll the same active clubs from stale setup screens @accessibility", async ({
  page,
}) => {
  // Generate a full field through setup. Abandoning releases its clubs but
  // keeps them in the library so both forms can hand-pick the same rosters.
  await page.goto("/leagues/new");
  await button(page, "Next").click();
  await page.getByText("Advanced options", { exact: true }).click();
  await page.getByLabel("Master seed", { exact: true }).fill("eligible");
  await button(page, "Next").click();
  await page.getByLabel("League name").fill("Practice Cup");
  await button(page, "Create League").click();
  await expect(heading(page, "Practice Cup")).toBeVisible();
  await page.goto("/leagues");
  await button(page, "Abandon season").click();
  await button(page, "Abandon permanently").press("Enter");
  await expect(heading(page, "Who takes the Cup?")).toBeVisible();

  const tabs = [page, await page.context().newPage()];
  const names = ["Northern Cup", "Southern Cup"];
  await Promise.all(
    tabs.map(async (tab, i) => {
      await tab.goto("/leagues/new");
      await button(tab, "Next").click();
      await button(tab, "Hand-pick").click();
      const choices = tab.locator(".season-club");
      for (let j = 0; j < 8; j++) await choices.nth(j).click();
      await button(tab, "Next").click();
      await tab.getByLabel("League name").fill(names[i]);
    }),
  );
  await Promise.all(tabs.map((tab) => button(tab, "Create League").press("Enter")));
  await Promise.all(
    tabs.map((tab, i) => expect(heading(tab, names[i]).or(tab.getByRole("alert"))).toBeVisible()),
  );
  const win = (await heading(page, names[0]).isVisible()) ? 0 : 1;
  const blocked = tabs[1 - win];
  await expect(blocked.getByRole("alert")).toContainText(
    "already plays in " + names[win] + ". Reload to see the saved season.",
  );
  await expect(blocked.getByLabel("League name")).toHaveValue(names[1 - win]);
  await expect(button(blocked, "Create League")).toBeEnabled();
  for (const tab of tabs) {
    await tab.goto("/leagues");
    await expect(heading(tab, names[win])).toBeVisible();
    await expect(heading(tab, names[1 - win])).toHaveCount(0);
    await expect(button(tab, "Abandon season")).toHaveCount(1);
  }
});

async function openInTwoTabs(page: Page) {
  await page.goto("/leagues/new");
  await button(page, "Next").click();
  await page.getByText("Advanced options", { exact: true }).click();
  await page.getByLabel("Master seed", { exact: true }).fill("multi-tab");
  await button(page, "Next").click();
  await page.getByLabel("League name").fill(initial);
  await button(page, "Create League").click();
  await expect(heading(page, initial)).toBeVisible();
  const peer = await page.context().newPage();
  // Both pages must read the same durable snapshot before either starts an edit.
  await expect(async () => {
    await peer.goto(page.url());
    await expect(heading(peer, initial)).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 12000 });
  for (const tab of [page, peer]) await expect(button(tab, "Auto-simulate")).toHaveCount(4);
  return peer;
}

async function rename(page: Page, to: string) {
  await button(page, "Rename " + initial).click();
  await page.getByRole("dialog").getByLabel("League name").fill(to);
}

async function finish(page: Page, i: number) {
  const row = fixture(page, i);
  await row.getByRole("button", { name: "Auto-simulate" }).click();
  const result = row.getByRole("button", { name: /Box score/ });
  await expect(result).toBeVisible({ timeout: 30000 });
  return result.innerText();
}

test("two league tabs keep a rename and both separately simulated games on reload", async ({
  page,
}) => {
  const peer = await openInTwoTabs(page);
  await rename(page, "Aurora Cup");
  await button(page, "Save name").click();
  await expect(heading(page, "Aurora Cup")).toBeVisible();
  const a = await finish(page, 0);
  // The peer stays open throughout and submits a different day-one game.
  const b = await finish(peer, 1);
  await expect(async () => {
    await page.reload();
    await expect(fixture(page, 1).getByRole("button", { name: /Box score/ })).toHaveText(b, {
      timeout: 1500,
    });
  }).toPass({ timeout: 12000 });
  await peer.reload();
  for (const tab of [page, peer]) {
    await expect(heading(tab, "Aurora Cup")).toBeVisible();
    await expect(fixture(tab, 0).getByRole("button", { name: /Box score/ })).toHaveText(a);
    await expect(fixture(tab, 1).getByRole("button", { name: /Box score/ })).toHaveText(b);
    await expect(button(tab, "Auto-simulate")).toHaveCount(2);
    const played = await tab.locator(".season-standings tbody td:nth-child(3)").allTextContents();
    expect(played.sort()).toEqual(["0", "0", "0", "0", "1", "1", "1", "1"]);
    await expect(tab.getByRole("alert")).toHaveCount(0);
  }
});

test("a stale rename cannot restore a season abandoned in another tab @accessibility", async ({
  page,
}) => {
  const peer = await openInTwoTabs(page);
  await rename(peer, "Late change");
  await page.goto("/leagues");
  await button(page, "Abandon season").click();
  await button(page, "Abandon permanently").press("Enter");
  await expect(heading(page, "Who takes the Cup?")).toBeVisible();
  // Confirm the deletion reached storage before submitting the old form.
  await page.reload();
  await expect(heading(page, "Who takes the Cup?")).toBeVisible();
  await button(peer, "Save name").focus();
  await peer.keyboard.press("Enter");
  await expect(peer.getByRole("alert")).toContainText(/removed|abandoned|reload/i);
  await peer.reload();
  await expect(heading(peer, "League unavailable")).toBeVisible();
  await page.reload();
  await expect(heading(page, "Who takes the Cup?")).toBeVisible();
  await expect(button(page, "Continue")).toHaveCount(0);
});

test("a whole day of queued results cannot undo a rename saved in another tab", async ({
  page,
}) => {
  const peer = await openInTwoTabs(page);
  await rename(page, "Pacific Cup");
  await button(page, "Save name").click();
  await expect(heading(page, "Pacific Cup")).toBeVisible();
  await button(peer, "Simulate today's games").click();
  await expect(heading(peer, "Today · Day 2")).toBeVisible({ timeout: 60000 });
  await expect(async () => {
    await page.reload();
    await expect(heading(page, "Today · Day 2")).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 12000 });
  await peer.reload();
  for (const tab of [page, peer]) {
    await expect(heading(tab, "Pacific Cup")).toBeVisible({ timeout: 5000 });
    await expect(heading(tab, "Today · Day 2")).toBeVisible();
    await button(tab, "Schedule").click();
    await button(tab, "Yesterday").click();
    await expect(tab.getByRole("button", { name: /Box score/ })).toHaveCount(4);
  }
});

test("a late watched final with a different goalie cannot replace a completed fixture or its career entry", async ({
  page,
}) => {
  const peer = await openInTwoTabs(page);
  // Choose a different starter before the other tab records the match. Even
  // if the final scores tie across runs, the goalies’ ice time must differ.
  await fixture(peer, 0).getByRole("button", { name: "Watch" }).click();
  const selector = peer.getByRole("dialog").getByRole("combobox").first();
  await expect(selector).toHaveValue("18");
  await selector.selectOption("19");
  await finish(page, 0);
  await fixture(page, 0)
    .getByRole("button", { name: /Box score/ })
    .click();
  await expect(page.locator("table")).toHaveCount(3);
  const original = await page.locator("table").allTextContents();
  await button(peer, "Drop the puck").click();
  await button(peer, "Classic").click();
  await peer.getByLabel("Game speed").selectOption("Instant");
  await expect(heading(peer, "Final recap")).toBeVisible({ timeout: 30000 });
  await expect(peer.getByRole("alert")).toContainText(/reload|different result/i);
  await page.reload();
  await expect(page.locator("table")).toHaveText(original);
  await peer.goto("/stats");
  const log = heading(peer, "Game log").locator("../..").getByRole("button");
  await expect(log).toHaveCount(1);
  await log.click();
  await expect(peer.locator("table")).toHaveText(original);
  await peer.goto("/saves");
  await expect(peer.getByText("No saved games yet.")).toBeVisible({ timeout: 5000 });
});
