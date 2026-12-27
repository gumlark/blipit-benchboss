import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

test(
  "Classic and 3D highlights replay the same goals without changing the final or career",
  { tag: "@accessibility" },
  async ({ page }) => {
    test.setTimeout(200000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: "reduce" });
    // Observe real game records and one-shot sounds. No mock storage or audio.
    await page.addInitScript(() => {
      for (const method of ["add", "put"] as const) {
        const write = IDBObjectStore.prototype[method];
        IDBObjectStore.prototype[method] = function (...args) {
          if (args[0]?.id?.startsWith?.("record:")) {
            const counts = document.documentElement.dataset;
            counts.finals = String(Number(counts.finals ?? 0) + 1);
          }
          return Reflect.apply(write, this, args);
        };
      }
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (!this.loop && document.querySelector(".highlight-controls")) {
          const counts = document.documentElement.dataset;
          counts.replaySounds = String(Number(counts.replaySounds ?? 0) + 1);
        }
        return Reflect.apply(start, this, args);
      };
    });
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const enter = (name: string) => button(name).press("Enter");
    const heading = (name: string) => page.getByRole("heading", { name, exact: true });
    const controls = page.getByRole("group", { name: "Highlights controls" });
    const chapter = controls.getByRole("status");
    const root = page.locator("html");
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("winter0");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await page.getByLabel("Game speed").selectOption("Instant");
    await expect(heading("Final recap")).toBeVisible({ timeout: 60000 });
    await expect(root).toHaveAttribute("data-finals", "1");
    const goals = heading("Scoring summary").locator("..");
    const scorers = await goals.locator("b").allTextContents();
    const final = await page.locator(".side-score strong").allTextContents();
    const summary = await goals.innerText();
    expect(scorers.length).toBeGreaterThan(2);
    expect(Number(final[0]) + Number(final[1])).toBe(scorers.length);
    const firstClub = (await goals.locator("small").first().innerText()).split(" · ")[2];
    const teams = await page.locator(".side-score b").allTextContents();
    expect(teams).toContain(firstClub);
    const secondScore = teams.map((team) => (team === firstClub ? "1" : "0"));

    for (const tv of [false, true]) {
      if (tv) {
        await enter("3D");
        await expect(page.locator(".arena canvas")).toHaveAttribute("data-shot", /.+/, {
          timeout: 60000,
        });
      }
      const scoreboard = page.locator(tv ? ".score-dial" : ".bug");
      const score = scoreboard.locator("strong");
      const clock = scoreboard.locator(tv ? ".bug-clock b" : ".time b");
      await expect(score).toHaveText(final);
      await enter("Highlights");
      // Freeze playback before inspecting the opening score. Leave the
      // initial focus alone so the focus assertion still checks the app.
      await page.keyboard.press("k");
      await expect(button("Next highlight")).toBeFocused();
      await expect(button("Resume")).toBeEnabled();
      await expect(heading("Final recap")).toHaveCount(0);
      await expect(chapter).toHaveAttribute("aria-atomic", "true");
      await expect(chapter).toContainText("Highlight 1/" + scorers.length);
      await expect(chapter).toContainText(scorers[0]);
      await expect(scoreboard).toContainText("Replay");
      await expect(score).toHaveText(["0", "0"]);
      await enter("Start this highlight again");
      await expect(score).toHaveText(["0", "0"]);
      await expect(button("Resume")).toBeEnabled();
      const firstClock = await clock.innerText();
      await enter("Next highlight");
      await expect(chapter).toContainText("Highlight 2/" + scorers.length);
      await expect(chapter).toContainText(scorers[1]);
      await expect(score).toHaveText(secondScore);
      await expect(clock).not.toHaveText(firstClock);
      await enter("Previous highlight");
      await expect(chapter).toContainText(scorers[0]);
      await expect(clock).toHaveText(firstClock);
      await expect(score).toHaveText(["0", "0"]);
      const { violations } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect
        .soft(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
        .toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(1);
      await expect(clock).toHaveText(firstClock);
      await enter("Resume");
      await expect(clock).not.toHaveText(firstClock);
      await enter("Done");
      await expect(button("Highlights")).toBeFocused();
      await expect(controls).toHaveCount(0);
      await expect(scoreboard).toContainText("Final");
      await expect(score).toHaveText(final);
      await expect(goals).toHaveText(summary, { useInnerText: true });
      await expect(root).toHaveAttribute("data-finals", "1");
      await expect(root).not.toHaveAttribute("data-replay-sounds", /.+/);
    }
    await page.goto("/stats");
    await page.reload();
    await expect(heading("Game log").locator("../..").getByRole("button")).toHaveCount(1);
    const records = heading("Team records").locator("..");
    await expect(records.locator("tbody tr td:nth-child(2)")).toHaveText(["1", "1"]);
    expect(errors).toEqual([]);
  },
);
