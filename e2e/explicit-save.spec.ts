import { expect, test } from "@playwright/test";

test(
  "a rejected named save retains the draft and permits a keyboard retry",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("save-recovery");
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button("Drop the puck").click();
    await button("Pause").click();
    await button("Save game").press("Enter");
    const dialog = page.getByRole("dialog", { name: "Save game" });
    const name = dialog.getByRole("textbox", { name: "Save name" });
    await name.fill("Rinkside");
    // Reject only this named snapshot. The opening autosave and retry can commit.
    await page.evaluate(() => {
      for (const action of ["add", "put"] as const) {
        const original = IDBObjectStore.prototype[action];
        IDBObjectStore.prototype[action] = function (...args) {
          const row = args[0];
          if (row?.id?.startsWith("slot:") && JSON.parse(row.value).label === "Rinkside") {
            throw new DOMException("Storage full", "QuotaExceededError");
          }
          return Reflect.apply(original, this, args);
        };
      }
    });
    await name.press("Enter");
    const alert = dialog.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Save failed");
    await expect(page.getByText("Saved on this device.")).toHaveCount(0);
    await expect(name).toBeFocused();
    await expect(name).toHaveValue("Rinkside");
    await expect(name).toBeEditable();
    await name.fill("Ice level");
    await name.press("Enter");
    await expect(page.getByText("Saved on this device.")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
    await expect(button("Save game")).toBeFocused();
    await page.goto("/saves");
    await expect(page.getByRole("heading", { name: "Ice level" })).toBeVisible();
    await expect(button("Resume")).toHaveCount(1);
  },
);
