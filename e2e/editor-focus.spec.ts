import { expect, test, type Locator, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function focused(target: Locator) {
  await expect(target).toBeFocused();
  await expect(target).toBeInViewport();
  await expect
    .poll(() =>
      target.evaluate((node) => {
        const r = node.getBoundingClientRect();
        return node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    )
    .toBe(true);
}

test(
  "team creation keeps focus through generation, review and browser Back",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/teams/new");
    const title = page.getByRole("heading", { level: 1 });
    await focused(title);
    const teamName = page.getByLabel("Team name", { exact: true });
    await teamName.fill("Junipers");
    await expect(teamName).toBeFocused();
    const make = button(page, "Make the whole team for me");
    if (hasTouch) await make.tap();
    else await make.press("Enter");
    const review = button(page, "Review 23 players");
    await focused(review);
    await expect(page.locator(".club-rail [aria-live=polite]")).toContainText(
      "23 players are ready",
    );
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tab", { name: "Lineup" })).toBeVisible();
    await focused(title);
    await page.goBack();
    await expect(teamName).toHaveValue("Junipers");
    await focused(title);
    await page.reload();
    await expect(review).toBeVisible();
    await focused(title);
    await button(page, "Save team").press("Enter");
    await expect(page).toHaveURL(/\/teams$/);
    const edit = page
      .getByRole("article")
      .filter({ hasText: "Junipers" })
      .getByRole("button", { name: "Edit", exact: true });
    await edit.press("Enter");
    await focused(title);
    await expect(title).toHaveText("Junipers");
    await button(page, "Cancel").press("Enter");
    await focused(edit);
    await button(page, "Create new team").press("Enter");
    await focused(title);
    await expect(teamName).toHaveValue("");
  },
);

test(
  "filling an empty roster moves focus to a player and keeps Undo available",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/teams/new");
    await button(page, "Players").press("Enter");
    const fill = button(page, "Fill them for me");
    if (hasTouch) await fill.tap();
    else await fill.press("Space");
    const lineup = page.locator(".club-open");
    await expect(lineup).toHaveCount(23);
    await focused(lineup.first());
    await expect(page.locator(".club-rail [aria-live=polite]")).toContainText(
      "Roster filled. 23 players.",
    );
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Player name", { exact: true })).toBeVisible();
    await button(page, "Done").press("Enter");
    await focused(lineup.first());
    await button(page, "Undo").press("Enter");
    await expect(fill).toBeVisible();
    await expect(lineup).toHaveCount(0);
    await focused(button(page, "Redo"));
  },
);
