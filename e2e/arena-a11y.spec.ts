import { expect, test } from "@playwright/test";

test(
  "keyboard camera controls release names and focus on a paused broadcast",
  { tag: "@accessibility" },
  async ({ page }) => {
    test.setTimeout(250000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const activate = async (name: string) => {
      const control = button(name);
      await control.focus();
      await page.keyboard.press("Enter");
    };
    // Count actual WebGL draws without replacing the renderer or its controls.
    await page.addInitScript(() => {
      const proto = WebGL2RenderingContext.prototype;
      const clear = proto.clear;
      proto.clear = function (mask: number) {
        if (this.canvas instanceof HTMLCanvasElement) {
          const node = this.canvas;
          node.dataset.draws = String(Number(node.dataset.draws ?? 0) + 1);
        }
        return clear.call(this, mask);
      };
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("skate110");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await activate("Drop the puck");
    await activate("Pause");
    await expect(button("Resume")).toBeVisible();
    const clock = await page.locator(".time b").innerText();
    await expect(page.getByRole("img", { name: /Live rink/ })).toBeVisible();

    await activate("3D");
    const canvas = page.locator(".arena canvas");
    const station = page.getByRole("combobox", { name: "Camera", exact: true });
    await expect(canvas).toHaveAccessibleName("Rink · Director", { timeout: 60000 });
    const choose = async (name: string) => {
      const compact = !(await station.isVisible());
      if (compact) await activate("Broadcast settings");
      const label =
        name === "First skater"
          ? await station
              .locator("option")
              .filter({ hasText: / #\d+ · / })
              .first()
              .innerText()
          : name;
      await station.selectOption(label);
      if (compact) await activate("Close broadcast settings");
      return label;
    };
    await choose("Seat · center");
    await expect(canvas).toHaveAccessibleName(/Stands.*arrow keys.*plus or minus.*Home/, {
      timeout: 60000,
    });
    await canvas.focus();
    await expect(canvas).toBeFocused();
    for (const key of ["ArrowLeft", "=", "-", "Home"]) await page.keyboard.press(key);
    await page.keyboard.press("Tab");
    await expect(canvas).not.toBeFocused();

    await choose("Free");
    await expect(canvas).toHaveAccessibleDescription(/Arrow keys pan.*Shift.*zoom.*Home/);
    await expect(canvas).toHaveAccessibleName("Rink · Free");
    await canvas.focus();
    const draws = () => canvas.evaluate((el) => Number(el.dataset.draws ?? 0));
    const before = await draws();
    for (const key of ["ArrowDown", "Shift+ArrowRight", "=", "-", "Home"])
      await page.keyboard.press(key);
    await expect.poll(draws).toBeGreaterThan(before);
    const shift = await draws();
    await canvas.hover({ position: { x: 60, y: 110 } });
    await page.mouse.wheel(0, -120);
    await expect.poll(draws).toBeGreaterThan(shift);
    await choose("Seat · goal");
    await expect(canvas).toHaveAccessibleName(/Stands.*arrow keys/);
    await expect(canvas).not.toHaveAttribute("aria-description");
    // Switch from the real goalie equipment to a named skater and back
    // to the broadcast. The camera name and rendered view must follow.
    const views = new Set<string>();
    for (const subject of ["Home goalie", "First skater"]) {
      const count = await draws();
      const name = await choose(subject);
      await expect(canvas).toHaveAccessibleName("Rink · " + name);
      await expect(canvas).toHaveAttribute("data-shot", name);
      await expect.poll(draws).toBeGreaterThan(count);
      views.add((await canvas.screenshot()).toString("base64"));
    }
    expect(views.size).toBe(2);
    await choose("Wide");
    await expect(canvas).toHaveJSProperty("tabIndex", -1);
    await expect(canvas).toHaveAccessibleName("Rink · Wide");
    await activate("Classic");
    await expect(page.locator(".time b")).toHaveText(clock);
    await expect(button("Resume")).toBeVisible();
    expect(errors).toEqual([]);
  },
);
