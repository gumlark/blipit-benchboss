import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const seed = (page: Page) => page.getByLabel("Game seed");
const current = (page: Page) => page.evaluate(() => sessionStorage.getItem("ice:current"));

async function setup(page: Page, value: string) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/exhibition/new");
  await page.getByRole("radio", { name: "Classic", exact: true }).check();
  await seed(page).fill(value);
}

async function saveGame(page: Page, name: string) {
  await button(page, "Pause").click();
  await button(page, "Save game").click();
  await page.getByLabel("Save name").fill(name);
  await button(page, "Save").press("Enter");
  await expect(page.getByText("Saved on this device.", { exact: true })).toBeVisible();
}

async function fillSlots(page: Page, count: number) {
  for (let i = 0; i < count; i++) {
    await setup(page, "capacity-" + i);
    await button(page, "Drop the puck").press("Enter");
    await saveGame(page, "Night " + i);
  }
}

async function confirmOldest(page: Page) {
  await button(page, "Drop the puck").press("Enter");
  await expect(page.getByRole("alertdialog")).toHaveAccessibleDescription(/Night 0/);
  await button(page, "Replace save").press("Enter");
}

async function verifyLibrary(page: Page, names: string[]) {
  await page.goto("/saves");
  await expect(button(page, "Resume")).toHaveCount(names.length);
  for (const name of names) await expect(heading(page, name)).toBeVisible();
}

test("a rejected fourth save stays in setup and can be retried without losing a game @accessibility", async ({
  page,
}) => {
  await fillSlots(page, 3);
  await setup(page, "capacity-3");
  const before = await current(page);
  expect(before).toBeTruthy();
  // Fail only the new game's first write. A mounted game could otherwise
  // silently create a fourth slot on its next autosave.
  await page.evaluate(() => {
    let failed = false;
    for (const method of ["add", "put"] as const) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function (...args) {
        const row = args[0];
        if (
          !failed &&
          row?.id?.startsWith("slot:") &&
          JSON.parse(row.value).game.seed === "capacity-3"
        ) {
          failed = true;
          throw new DOMException("Storage full", "QuotaExceededError");
        }
        return Reflect.apply(original, this, args);
      };
    }
  });
  await confirmOldest(page);
  await expect(page.getByRole("alert")).toContainText(/save|space/i);
  await expect(page).toHaveURL(/\/exhibition\/new$/);
  await expect(seed(page)).toHaveValue("capacity-3");
  await expect(button(page, "Drop the puck")).toBeEnabled();
  expect(await current(page)).toBe(before);
  const peer = await page.context().newPage();
  await verifyLibrary(peer, ["Night 0", "Night 1", "Night 2"]);

  await confirmOldest(page);
  await saveGame(page, "Night 3");
  await verifyLibrary(peer, ["Night 1", "Night 2", "Night 3"]);
  await expect(heading(peer, "Night 0")).toHaveCount(0);
});

test("two tabs racing for the last exhibition slot admit just one new game", async ({ page }) => {
  await fillSlots(page, 2);
  const peer = await page.context().newPage();
  const tabs = [page, peer];
  // Both setup forms read the same two games before either tab starts one.
  await Promise.all(tabs.map((tab, i) => setup(tab, "last-slot-" + i)));
  await Promise.all(tabs.map((tab) => button(tab, "Drop the puck").press("Enter")));
  await Promise.all(
    tabs.map((tab) => expect(button(tab, "Pause").or(tab.getByRole("alert"))).toBeVisible()),
  );
  const [winner, blocked] = (await button(page, "Pause").isVisible()) ? [page, peer] : [peer, page];
  await expect(blocked.getByRole("alert")).toContainText(/reload/i);
  await expect(blocked).toHaveURL(/\/exhibition\/new$/);
  await expect(seed(blocked)).toHaveValue("last-slot-" + tabs.indexOf(blocked));
  await saveGame(winner, "Night 2");
  await verifyLibrary(blocked, ["Night 0", "Night 1", "Night 2"]);
});

test("a stale replacement prompt never removes a game renamed in the other tab @accessibility", async ({
  page,
}) => {
  await fillSlots(page, 3);
  await setup(page, "stale-replacement");
  await button(page, "Drop the puck").press("Enter");
  await expect(page.getByRole("alertdialog")).toHaveAccessibleDescription(/Night 0/);

  const peer = await page.context().newPage();
  await verifyLibrary(peer, ["Night 0", "Night 1", "Night 2"]);
  await heading(peer, "Night 0").locator("../..").getByRole("button", { name: "Resume" }).click();
  await saveGame(peer, "Kept by the other tab");

  await button(page, "Replace save").press("Enter");
  await expect(page.getByRole("alert")).toContainText(/reload/i);
  await expect(page).toHaveURL(/\/exhibition\/new$/);
  await expect(seed(page)).toHaveValue("stale-replacement");
  await verifyLibrary(page, ["Kept by the other tab", "Night 1", "Night 2"]);
  await expect(heading(page, "Night 0")).toHaveCount(0);
});
