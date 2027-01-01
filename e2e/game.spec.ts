import { chooseWinterSeed } from "./fixtures/exhibition";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true }).first();
async function start(p: Page, manage = false) {
  await p.goto("/exhibition/new");
  await chooseWinterSeed(p);
  if (manage) await p.getByRole("radio", { name: /^Away \(/ }).check();
  await p.getByRole("radio", { name: "Classic", exact: true }).check();
  await button(p, "Drop the puck").click();
  await expect(p.locator(".bug")).toBeVisible();
}
test("studio intro, live bench decisions, named save, reload, replay and career", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("/");
  await button(p, "Skip intro").click();
  await expect(button(p, "New Exhibition Game")).toBeVisible();
  await start(p, true);
  await expect(button(p, "Press high")).toBeVisible();
  await button(p, "Press high").click();
  await button(p, "Pause").click();
  await button(p, "STS bench").click();
  await p.getByLabel("Breakout").selectOption("Chip");
  await button(p, "Close").click();
  await button(p, "Save game").click();
  await p.getByLabel("Save name").fill("Winter derby");
  await button(p, "Save").click();
  await expect(p.getByText("Saved on this device.")).toBeVisible();
  const header = p.getByRole("banner");
  await header.getByRole("link", { name: "Saves", exact: true }).click();
  await expect(p.getByText("Winter derby")).toBeVisible();
  await p.reload();
  await button(p, "Resume").click();
  await button(p, "STS bench").click();
  await expect(p.getByLabel("Breakout")).toHaveValue("Chip");
  await p.getByRole("combobox", { name: "Manager Mode", exact: true }).selectOption("-1");
  await button(p, "Close").click();
  await expect(button(p, "Replay")).toBeEnabled();
  await p.waitForTimeout(2500);
  await button(p, "Replay").click();
  await button(p, "Pause").click();
  await button(p, "Return to live").click();
  await expect(button(p, "Pause")).toBeVisible();
  await p.getByLabel("Game speed").selectOption("Instant");
  await expect(p.getByText("Final recap")).toBeVisible();
  await button(p, "Box score").click();
  await expect(p.getByText("Scoring summary")).toBeVisible();
  const more = button(p, "More pages and settings");
  if (await more.isVisible()) await more.click();
  await header.getByRole("link", { name: /^Career Stats$/i }).click();
  await expect(p.locator("table").first().locator("tbody tr")).toHaveCount(2);
  await p.reload();
  await expect(p.locator("table").first().locator("tbody tr")).toHaveCount(2);
  expect(errors).toEqual([]);
});
test("3D, camera, replay, live, radio and Classic share one paused score", async ({ page: p }) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await start(p);
  await p.waitForTimeout(3200);
  await button(p, "Pause").click();
  const clock = await p.locator(".time b").innerText();
  await button(p, "3D").click();
  await expect(p.locator(".arena canvas")).toBeVisible();
  const camera = p.getByRole("combobox", { name: "Camera", exact: true });
  const compact = !(await camera.isVisible());
  if (compact) await button(p, "Broadcast settings").click();
  await camera.selectOption("Free");
  await expect(p.getByLabel("Rink · Free")).toBeVisible();
  await camera.blur();
  if (compact) {
    const close = button(p, "Close broadcast settings");
    await close.click();
    await button(p, "Broadcast settings").blur();
  }
  await p.keyboard.press("c");
  await expect(p.locator(".tv-quick select[aria-label=Camera]")).toHaveValue("Seat · center");
  await expect(p.getByRole("img", { name: /Stands.*Drag|Rink · Seat · center/ })).toBeVisible();
  await button(p, "Radio").click();
  await expect(p.getByText("Ice Radio")).toBeVisible();
  await button(p, "Classic").click();
  await expect(p.locator(".time b")).toHaveText(clock);
  await p.keyboard.press("r");
  await expect(p.getByLabel("Replay position")).toBeVisible();
  await p.keyboard.press("r");
  await expect(p.getByLabel("Replay position")).toHaveCount(0);
  await expect(button(p, "Resume")).toBeVisible();
  expect(errors).toEqual([]);
});
test("failed WebGL, missing voices and denied notifications leave a playable game", async ({
  page: p,
  context,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(window, "Notification", {
      value: { permission: "denied", requestPermission: async () => "denied" },
    });
    const old = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (kind: string, ...args: unknown[]) {
        return kind.startsWith("webgl") ? null : Reflect.apply(old, this, [kind, ...args]);
      },
    });
  });
  await p.route("**/voices/**", (r) => r.fulfill({ status: 404, body: "" }));
  await start(p);
  await button(p, "Broadcast settings").click();
  await button(p, "Enable decision alerts").click();
  await expect(p.getByText(/Permission denied/)).toBeVisible();
  await button(p, "Close").click();
  await button(p, "3D").click();
  await expect(p.getByText(/3D unavailable/)).toBeVisible();
  await expect(p.locator(".rink")).toBeVisible();
  await button(p, "Radio").click();
  await expect(p.locator(".caption")).toBeVisible();
});
test("installed shell can open a new exhibition offline", async ({ page: p, context }) => {
  await p.goto("/teams");
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await p.reload();
  await expect(button(p, "Create new team")).toBeVisible();
  await context.setOffline(true);
  await start(p);
  await expect(p.locator(".rink")).toBeVisible();
  await context.setOffline(false);
});
test(
  "complete a season, open the champion and return after reload",
  { tag: "@accessibility" },
  async ({ page: p }) => {
    test.setTimeout(240000);
    await p.goto("/leagues/new");
    await button(p, "Next").click();
    await p.getByText("Advanced options", { exact: true }).click();
    await p.getByLabel("Master seed", { exact: true }).fill("league-audit");
    await p.getByLabel("Club theme").selectOption("Sci-fi");
    await p.getByRole("slider").press("End");
    await button(p, "Next").click();
    await button(p, "Create League").click();
    await button(p, "Simulate all the games left").click();
    await button(p, "Start simulation").press("Enter");
    await expect(button(p, "Schedule and box scores")).toBeVisible({ timeout: 180000 });
    await p.reload();
    await expect(button(p, "Schedule and box scores")).toBeVisible();
    const league = p.url();
    const period = (label: string, name: string) =>
      p.getByRole("group", { name: label, exact: true }).getByRole("button", { name, exact: true });
    const scan = async () => {
      await p.evaluate(() => document.fonts.ready);
      const { violations } = await new AxeBuilder({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect
        .soft(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
        .toEqual([]);
    };
    const category = p.getByLabel("Category");
    const playoffLeaders = period("Leaders period", "Playoffs");
    const playoffCard = period("Stats period", "Playoffs");
    const card = p.getByRole("article", { name: "Player card" });
    await category.selectOption("GAA");
    await playoffLeaders.press("Enter");
    await expect(playoffLeaders).toHaveAttribute("aria-pressed", "true");
    await scan();
    const first = p.locator(".season-leader button").first();
    const goalie = await first.innerText();
    await first.press("Enter");
    await expect(card.getByRole("heading", { level: 1 })).toHaveText(goalie);
    await expect(playoffCard).toHaveAttribute("aria-pressed", "true");
    await expect(p.locator(".player-report").getByRole("status")).toContainText("Playoffs");
    await scan();
    const path = p.url();
    await p.reload();
    await expect(p).toHaveURL(path);
    await expect(playoffCard).toHaveAttribute("aria-pressed", "true");
    await p.goBack();
    await expect(p).toHaveURL(league);
    await expect(category).toHaveValue("GAA");
    await expect(playoffLeaders).toHaveAttribute("aria-pressed", "true");
    const regularLeaders = period("Leaders period", "Regular season");
    await regularLeaders.click();
    await first.press("Enter");
    await expect(period("Stats period", "Regular season")).toHaveAttribute("aria-pressed", "true");
    await p.goBack();
    await p.getByRole("button", { name: /Final MVP/ }).press("Enter");
    await expect(playoffCard).toHaveAttribute("aria-pressed", "true");
    await expect(p.locator(".player-report").getByRole("status")).toContainText("Playoffs");
    await scan();
    await p.goBack();
    await expect(p).toHaveURL(league);
    await expect(regularLeaders).toHaveAttribute("aria-pressed", "true");
    await button(p, "Schedule and box scores").click();
    await expect(p).toHaveURL(/schedule$/);
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1);
  },
);
