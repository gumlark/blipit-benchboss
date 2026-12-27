import { expect, test, type Page } from "@playwright/test";
import type { Game } from "@blipit/engine";
import type { Box } from "@blipit/league";

// Export the same durable records the browser actually wrote. Pacing and
// switching the renderer must never change the event sequence or the box.
async function result(page: Page) {
  const state = await page.context().storageState({ indexedDB: true });
  type Database = { stores: { records: { value: unknown }[] }[] };
  const rows = state.origins
    .flatMap((o) =>
      "indexedDB" in o && Array.isArray(o.indexedDB) ? (o.indexedDB as Database[]) : [],
    )
    .flatMap((db) => db.stores)
    .flatMap((s) => s.records)
    .map((r) => r.value as { id?: string; value?: string });
  const get = (key: string) =>
    JSON.parse(rows.find((r) => r?.id?.startsWith(key))?.value ?? "null");
  const game: Game | undefined = get("slot:")?.game;
  const box: Box | undefined = get("record:")?.box;
  if (!box || game?.phase !== "final") return;
  return { events: game.events, box: { ...box, id: "" } };
}
test("an automatic replay, reload, radio replay and next-play skips preserve the complete final", async ({
  browser,
  baseURL,
  viewport,
  isMobile,
  hasTouch,
}) => {
  test.setTimeout(240000);
  let baseline: Awaited<ReturnType<typeof result>>;
  for (const mode of ["Instant", "3D", "Radio", "Classic"]) {
    const page = await browser.newPage({
      baseURL,
      viewport,
      isMobile,
      hasTouch,
      reducedMotion: "no-preference",
    });
    try {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
      const press = (name: string) => button(name).press("Enter");
      await page.goto("/exhibition/new");
      await page.getByLabel("Game seed").fill("onair9");
      await page
        .getByRole("radio", { name: mode === "Instant" ? "Classic" : mode, exact: true })
        .check();
      await press("Drop the puck");
      const seek = page.getByLabel("Replay position");
      if (mode === "3D") {
        await expect(page.locator(".arena canvas")).toHaveAttribute("data-shot", /.+/, {
          timeout: 60000,
        });
        await press("Skip intro");
        await expect(seek).toBeVisible({ timeout: 60000 });
        await expect(seek).toHaveCount(0, { timeout: 60000 });
        await press("Pause");
        await expect(page.locator(".score-dial strong")).toHaveText(["1", "0"]);
        await press("Classic");
        await expect(page.locator(".rink")).toBeVisible();
        await page.reload();
        await expect(button("Classic")).toBeVisible();
      } else if (mode === "Radio") {
        await press("Skip intro");
        await expect(page.locator(".time b")).toHaveText(/^19:5/);
        await press("Pause");
        await press("Replay");
        await expect(seek).toBeVisible();
        await press("Return to live");
      } else if (mode === "Classic") {
        await press("Pause");
        for (let n = 0; n < 6; n++) await page.keyboard.press("n");
      }
      await page.getByLabel("Game speed").selectOption("Instant");
      if (await button("Resume").isVisible()) await press("Resume");
      await expect(page.getByText("Final recap", { exact: true }).first()).toBeVisible({
        timeout: 60000,
      });
      await expect.poll(async () => !!(await result(page))).toBe(true);
      const actual = await result(page);
      expect(actual?.box.stats).toHaveLength(40);
      expect(actual?.events.length).toBeGreaterThan(1);
      if (mode === "Instant") baseline = actual;
      else expect(actual).toEqual(baseline);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }
});
