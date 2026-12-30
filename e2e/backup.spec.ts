import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const original = "blipiticev1";
const active = (page: Page) => page.evaluate(() => localStorage.getItem("ice:library:active:v1"));

// Compare the exhibition and final box in the two actual RxDB databases. The
// restored history row has a new sort timestamp outside the box.
async function savedMatch(page: Page, name: string) {
  type Database = { name: string; stores: { records: { value: unknown }[] }[] };
  const state = await page.context().storageState({ indexedDB: true });
  const rows = state.origins
    .flatMap((o) =>
      "indexedDB" in o && Array.isArray(o.indexedDB) ? (o.indexedDB as Database[]) : [],
    )
    .filter((db) => db.name.includes(name))
    .flatMap((db) => db.stores)
    .flatMap((store) => store.records)
    .map(({ value }) => value as { id?: string; value?: string });
  const get = (prefix: string) =>
    JSON.parse(rows.find((row) => row?.id?.startsWith(prefix))?.value ?? "null");
  return { slot: get("slot:"), box: get("record:")?.box };
}

async function accessible(page: Page) {
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
}

test(
  "download a played exhibition, retry a backup and delete only the restored game's copy",
  { tag: "@accessibility" },
  async ({ page }) => {
    test.setTimeout(180000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const heading = (name: string) => page.getByRole("heading", { name, exact: true });
    const press = (key: string) => page.keyboard.press(key);
    const label = "Winter final";
    const recover = page.getByRole("link", { name: "Back up or restore", exact: true });

    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("onair9");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await page.getByLabel("Game speed").selectOption("Instant");
    if (await button("Resume").isVisible()) await button("Resume").click();
    await expect(heading("Final recap")).toBeVisible({ timeout: 60000 });
    await button("Save game").press("Enter");
    const field = page.getByRole("textbox", { name: "Save name" });
    await field.fill(label);
    await field.press("Enter");
    await expect(page.getByText("Saved on this device.", { exact: true })).toBeVisible();
    await page.goto("/saves");
    await expect(heading(label)).toBeVisible();
    await expect(button("Recap")).toBeVisible();
    const before = await savedMatch(page, original);
    expect(before.slot).toMatchObject({ label, game: { phase: "final" } });
    expect(before.slot.game.events.length).toBeGreaterThan(10);
    expect(before.box.id).toBe(before.slot.game.id);
    expect(before.box.stats).toHaveLength(40);

    await expect(recover).toHaveAttribute("href", "/recover.html");
    await recover.press("Enter");
    await expect(page).toHaveURL(/\/recover\.html$/);
    await expect(heading("Back up or restore")).toBeVisible();
    await button("Prepare backup").press("Enter");
    const link = page.getByRole("link", { name: "Download backup" });
    await expect(link).toBeFocused();
    await accessible(page);
    const [download] = await Promise.all([page.waitForEvent("download"), press("Enter")]);
    const chunks: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) chunks.push(Buffer.from(chunk));
    const file = {
      name: download.suggestedFilename(),
      mimeType: "application/octet-stream",
      buffer: Buffer.concat(chunks),
    };
    await download.delete();
    expect(file.name).toMatch(/\.blipit$/);
    expect(file.buffer.length).toBeGreaterThan(0);
    const picker = page.getByLabel("Open a Bench Boss backup (.blipit)");
    await press("Tab");
    await expect(picker).toBeFocused();
    await expect(picker).toHaveAttribute("accept", ".blipit");
    await picker.setInputFiles({ ...file, buffer: Buffer.from("invalid backup") });
    const error = page.getByRole("alert");
    await expect(error).toBeFocused();
    await expect(error).toContainText(/supported \.blipit file|damaged or incomplete/i);
    await expect(picker).toHaveValue("");
    await expect(button("Use this copy")).toHaveCount(0);
    expect((await active(page)) ?? original).toBe(original);
    await accessible(page);

    // Cancel and choose the same filename a second time without reloading.
    const review = heading("Check your backup");
    await picker.setInputFiles(file);
    await expect(review).toBeFocused();
    await expect(error).toHaveCount(0);
    await expect(page.getByText(file.name, { exact: true })).toBeVisible();
    await expect(page.getByText(/1 saves? · 1 career games?$/i)).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await accessible(page);
    await press("Tab");
    await expect(button("Use this copy")).toBeFocused();
    await press("Tab");
    await expect(button("Cancel")).toBeFocused();
    await press("Enter");
    await expect(picker).toBeFocused();
    await expect(page.getByRole("status")).toContainText(/canceled/i);
    expect((await active(page)) ?? original).toBe(original);
    await picker.setInputFiles(file);
    await expect(review).toBeFocused();
    await press("Tab");
    await expect(button("Use this copy")).toBeFocused();
    await press("Enter");
    await expect(page).toHaveURL(/\/saves$/, { timeout: 30000 });
    await expect(heading(label)).toBeVisible();
    await expect(button("Recap")).toBeVisible();
    const copy = await active(page);
    expect(copy).toMatch(/^blipiticerestore[a-f0-9]{32}$/);
    expect(await savedMatch(page, copy!)).toEqual(before);
    expect(await page.evaluate(() => sessionStorage.getItem("ice:current"))).toBe(before.box.id);

    await button("Delete").press("Enter");
    await button("Delete save").press("Enter");
    const empty = page.getByText("No saved games yet.", { exact: true });
    await expect(empty).toBeVisible();
    await page.reload();
    await expect(empty).toBeVisible();
    expect(await active(page)).toBe(copy);
    expect((await savedMatch(page, copy!)).box).toEqual(before.box);
    await recover.press("Enter");
    await expect(heading("On this device")).toBeVisible();
    await accessible(page);
    await button("Open original library").press("Enter");
    await expect(page).toHaveURL(/\/saves$/);
    await expect(heading(label)).toBeVisible();
    await expect(button("Recap")).toBeVisible();
    expect(await active(page)).toBe(original);
    expect(await savedMatch(page, original)).toEqual(before);
  },
);
