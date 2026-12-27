import { expect, test, type Page } from "@playwright/test";
import {
  seatChoice,
  seatEye,
  seatName,
  seats,
  seatSections,
  rowCount,
  seatsPerRow,
  cameras,
  type SeatChoice,
} from "../packages/scene3d/src/cameras";

const more = (page: Page) =>
  page
    .getByRole("toolbar", { name: "Broadcast controls" })
    .getByRole("button", { name: "More", exact: true });

test("each seat resolves to a unique viewing position and the original camera order is intact", () => {
  expect(cameras[cameras.indexOf("Free") + 1]).toBe("Seat · center");
  expect(cameras.indexOf("Crease")).toBe(cameras.indexOf("Seat H · end · row 12") + 1);
  expect(cameras.filter((name) => name.startsWith("Seat "))).toEqual([...seats.keys()]);
  for (const [name, eye] of seats) expect(seatEye(name)).toEqual(eye);
  const places = new Set<string>();
  for (const section of Object.keys(seatSections) as SeatChoice["section"][]) {
    for (let row = 1; row <= rowCount; row++)
      for (let place = 1; place <= seatsPerRow; place++) {
        const choice = { section, row, place },
          name = seatName(choice);
        expect(seatChoice(name)).toEqual(choice);
        const eye = seatEye(name)!;
        // The rink has 28-foot corners centred at each (±72, ±14.5).
        const radius = Math.hypot(
          Math.max(0, Math.abs(eye.x) - 72),
          Math.max(0, Math.abs(eye.z) - 14.5),
        );
        expect(radius).toBeGreaterThan(28);
        places.add([eye.x, eye.y, eye.z].join(","));
      }
  }
  expect(places.size).toBe(Object.keys(seatSections).length * rowCount * seatsPerRow);
  expect(seatEye("Seat B · blue line · row 15")).toBeUndefined();
  expect(seatEye("Seat B · blue line · row 8 · seat 18")).toBeUndefined();
});

test(
  "pick a row by keyboard, watch the score, follow the puck and change sections",
  { tag: "@accessibility" },
  async ({ page }) => {
    test.setTimeout(250000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name: string) => page.getByRole("button", { name, exact: true }).first();
    const activate = async (name: string) => {
      await button(name).focus();
      await page.keyboard.press("Enter");
    };
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("skate110");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await activate("Drop the puck");
    await activate("Pause");
    await activate("3D");
    const rink = page.locator(".arena canvas");
    await expect(rink).toHaveAccessibleName("Rink · Director", { timeout: 60000 });
    await more(page).press("Enter");
    await activate("Choose a seat");
    const panel = page.getByTestId("seat-picker");
    await expect(panel).toBeVisible();
    await activate("Upper deck");
    await expect(button("Upper deck")).toHaveAttribute("aria-pressed", "true");
    const section = panel.getByRole("combobox", { name: "Section" });
    await expect(section.locator("option:checked")).toHaveText("B · blue line");
    await section.selectOption({ label: "C · corner" });
    const row = panel.getByRole("slider", { name: "Row, front to back" });
    const seat = panel.getByRole("slider", { name: "Seat along the row" });
    await row.press("End");
    await seat.press("Home");
    await expect(row).toHaveAttribute("aria-valuetext", "Row 14 of 14");
    await expect(seat).toHaveAttribute("aria-valuetext", "Seat 1 of 9");
    await panel.locator('path[data-section="B"]').click();
    await expect(section.locator("option:checked")).toHaveText("B · blue line");
    await expect(seat).toHaveValue("0");
    await expect(seat).toHaveAttribute("aria-valuetext", "Seat 1 of 9");
    await expect(row).toHaveValue("13");
    await expect(row).toHaveAttribute("aria-valuetext", "Row 14 of 14");
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await activate("Close seat map");
    await expect(rink).toHaveAttribute("data-seat-look", "play", { timeout: 40000 });
    await activate("Big screen");
    await expect(rink).toHaveAttribute("data-seat-look", "screen");
    await expect(button("Big screen")).toHaveAttribute("aria-pressed", "true");
    await rink.press("ArrowLeft");
    await expect(rink).toHaveAttribute("data-seat-look", "manual");
    await activate("Watch the play");
    await expect(rink).toHaveAttribute("data-seat-look", "play");
    await activate("Change seat");
    await expect(row).toHaveAttribute("aria-valuetext", "Row 14 of 14");
    await activate("Behind goal");
    await activate("Close seat map");
    await expect(button("Change seat")).toBeVisible();
    await activate("Return to Director");
    await expect(rink).toHaveAccessibleName("Rink · Director");
    await expect(button("Resume")).toBeVisible();
    // Leave the puck and let the controls time out during a real game.
    // The way back remains operable until the viewer explicitly hides it.
    await more(page).press("Enter");
    await page.getByLabel("Watch from").selectOption("seat");
    await activate("Close seat map");
    await button("Big screen").click();
    await button("Resume").click();
    const overlay = page.getByTestId("broadcast-overlay");
    await expect(overlay).toHaveAttribute("data-idle", "true", { timeout: 25000 });
    await expect(button("Watch the play")).toHaveCSS("pointer-events", "auto");
    await expect(page.getByTestId("broadcast-transport")).toHaveCSS("opacity", "0");
    await button("Watch the play").click();
    await expect(rink).toHaveAttribute("data-seat-look", "play");
    await activate("Pause");
    expect(errors).toEqual([]);
  },
);

test(
  "seat binoculars reset by keyboard, leave the picture for TV replay and return to the same seat",
  { tag: "@accessibility" },
  async ({ page, hasTouch }) => {
    const hit = (name: string) =>
      page.getByRole("button", { name, exact: true }).first().press("Enter");
    await page.goto("/exhibition/new");
    await page.getByLabel("Game seed").fill("mirrors");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await hit("Drop the puck");
    // Record a few seconds of real play so the replay can be paused before it ends.
    await expect(page.locator(".time b")).toHaveText(/^19:5[0-7]$/);
    await hit("Pause");
    await hit("3D");
    const rink = page.locator(".arena canvas");
    await expect(rink).toHaveAccessibleName("Rink · Director", { timeout: 60000 });
    await more(page).press("Enter");
    await page.getByRole("combobox", { name: "Watch from" }).selectOption("seat");
    await hit("Upper deck");
    await page.getByRole("slider", { name: "Seat along the row" }).press("End");
    await hit("Close seat map");
    const station = "Seat B · blue line · row 12 · seat 9";
    await expect(rink).toHaveAttribute("data-shot", station);
    const glasses = page.getByTestId("binoculars");
    await rink.press("=");
    await expect(rink).not.toHaveAttribute("data-binoculars", "true");
    await expect(glasses).toHaveCount(0);
    await rink.press("=");
    await expect(rink).toHaveAttribute("data-binoculars", "true");
    await expect(glasses).toBeVisible();
    await expect(glasses).toHaveCSS("mask-image", /radial-gradient/);
    await rink.press("Home");
    await expect(rink).not.toHaveAttribute("data-binoculars", "true");
    await expect(glasses).toHaveCount(0);
    await expect(rink).toHaveAttribute("data-seat-look", "play");

    await rink.scrollIntoViewIfNeeded();
    if (hasTouch) {
      // Chromium's two touch points exercise the real pinch handlers and pointer capture.
      const cdp = await page.context().newCDPSession(page);
      const [x, y] = await rink.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      });
      const fingers = (radius: number) => [
        { id: 0, x: x - radius, y },
        { id: 1, x: x + radius, y },
      ];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(21) });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(65) });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await cdp.detach();
    } else {
      await rink.hover();
      await page.mouse.wheel(0, -240);
      await page.mouse.wheel(0, -240);
    }
    await expect(rink).toHaveAttribute("data-binoculars", "true");
    await expect(glasses).toBeVisible();
    await hit("Replay");
    await hit("Pause");
    await expect(page.getByLabel("Replay position")).toBeVisible();
    await expect(rink).toHaveAccessibleName("Rink · Director");
    await expect(rink).toHaveAttribute("data-shot", /^(Rinkside|Draw|High slot|Goal line)$/);
    await expect(rink).not.toHaveAttribute("data-binoculars", "true");
    await expect(glasses).toHaveCount(0);
    await expect(rink).toHaveCSS("mask-image", "none");
    await hit("Return to live");
    await expect(rink).toHaveAttribute("data-shot", station);
    await expect(rink).toHaveAttribute("data-seat-look", "play");
    await expect(rink).not.toHaveAttribute("data-binoculars", "true");
    await rink.press("=");
    await rink.press("=");
    await expect(rink).toHaveAttribute("data-binoculars", "true");
    await expect(glasses).toBeVisible();
    await hit("Return to Director");
    await expect(rink).toHaveAccessibleName("Rink · Director");
    await expect(rink).not.toHaveAttribute("data-binoculars", "true");
    await expect(glasses).toHaveCount(0);
  },
);
