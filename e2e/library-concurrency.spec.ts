import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const reload = " Reload to see what’s saved on this device.";
const teamName = (page: Page) => page.getByLabel("Team name", { exact: true });
const saveDialog = (page: Page) => page.getByRole("dialog", { name: "Save game" });

async function nameGame(page: Page, label: string) {
  await button(page, "Save game").press("Enter");
  const name = saveDialog(page).getByRole("textbox", { name: "Save name" });
  await name.fill(label);
  await name.press("Enter");
  return name;
}

async function deleteGame(page: Page) {
  await button(page, "Delete").click();
  await button(page, "Delete save").press("Enter");
}

test("a stale exhibition tab cannot delete a newer save or restore it on pagehide @accessibility", async ({
  page,
}) => {
  await page.goto("/exhibition/new");
  await page.getByLabel("Game seed").fill("library-two-tabs");
  await page.getByRole("radio", { name: "Classic", exact: true }).check();
  await button(page, "Drop the puck").click();
  await button(page, "Pause").click();
  await nameGame(page, "First period");
  await expect(saveDialog(page)).toHaveCount(0);
  await expect(page.getByText("Saved on this device.", { exact: true })).toBeVisible();

  const peer = await page.context().newPage();
  await peer.goto("/saves");
  await expect(heading(peer, "First period")).toBeVisible();
  await nameGame(page, "Power play");
  await expect(saveDialog(page)).toHaveCount(0);
  await expect(page.getByText("Saved on this device.", { exact: true })).toBeVisible();

  // The peer still holds the revision it opened before the rename.
  await deleteGame(peer);
  await expect(peer.getByRole("alert")).toContainText(
    "Another tab changed or deleted this game. The save wasn’t removed." + reload,
  );
  await peer.reload();
  await expect(heading(peer, "Power play")).toBeVisible();
  await expect(button(peer, "Resume")).toHaveCount(1);
  await deleteGame(peer);
  await expect(peer.getByText("No saved games yet.")).toBeVisible();

  // The original game is now stale. Neither explicit save nor leaving the
  // active game should bring a deleted slot back into the library.
  const draft = await nameGame(page, "Late edit");
  await expect(saveDialog(page).getByRole("alert")).toContainText(
    "Another tab changed or deleted this game. Progress wasn’t saved." + reload,
  );
  await expect(draft).toHaveValue("Late edit");
  await expect(draft).toBeEditable();
  await expect(page.getByText("Saved on this device.", { exact: true })).toHaveCount(0);
  await page.goto("/saves");
  await expect(page.getByText("No saved games yet.")).toBeVisible();
  await peer.reload();
  await expect(peer.getByText("No saved games yet.")).toBeVisible();
  await expect(button(peer, "Resume")).toHaveCount(0);
});

test("a stale team edit leaves the draft open and preserves the other tab’s roster @accessibility", async ({
  page,
}) => {
  await page.goto("/teams/new");
  await teamName(page).fill("Nordic Owls");
  await page.getByLabel("City (optional)").fill("Everest");
  await button(page, "Make the whole team for me").click();
  await button(page, "Save team").click();
  await button(page, "Open Everest Nordic Owls").click();
  await expect(teamName(page)).toHaveValue("Nordic Owls");

  const peer = await page.context().newPage();
  await peer.goto(page.url());
  await expect(teamName(peer)).toHaveValue("Nordic Owls");
  await teamName(peer).fill("Aurora Owls");
  await teamName(page).fill("Arctic Owls");
  await button(page, "Save team").press("Enter");
  await expect(button(page, "Open Everest Arctic Owls")).toBeVisible();

  await button(peer, "Save team").press("Enter");
  const conflict = peer.getByRole("alert");
  await expect(conflict).toContainText(
    "Another tab changed or removed this team. Your edit wasn’t saved." + reload,
  );
  await expect(conflict).toBeFocused();
  await expect(teamName(peer)).toHaveValue("Aurora Owls");
  await expect(teamName(peer)).toBeEditable();
  await page.reload();
  await expect(button(page, "Open Everest Arctic Owls")).toBeVisible();
  await expect(button(page, "Open Everest Aurora Owls")).toHaveCount(0);
  await expect(button(page, "Open Everest Nordic Owls")).toHaveCount(0);
});
