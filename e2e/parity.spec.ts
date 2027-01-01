import { test, expect, type Locator, type Page } from "@playwright/test";

const button = (root: Page | Locator, name: string) =>
  root.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const clubs = (page: Page) => page.getByRole("article");
const open = async (page: Page, name: string) => {
  const banner = page.getByRole("banner");
  const target =
    name === "Settings"
      ? button(banner, name)
      : banner.getByRole("link", {
          name: name === "Home" ? "BlipIt Bench Boss Hockey Home · Beta" : name,
          exact: true,
        });
  const more = button(banner, "More pages and settings");
  const compact = !(await target.isVisible()) && (await more.isVisible());
  if (compact) await more.click();
  await target.press("Enter");
  return compact ? more : target;
};
const fits = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("offline music continues through menus and Help and yields to the game", async ({
  page,
  context,
}) => {
  page.setDefaultTimeout(9000);
  type AudioPage = Window & { menuTrack?: AudioBufferSourceNode; starts?: number };
  // Retain the actual browser source so the checks can inspect playback and PCM data.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = Reflect.apply(start, this, args);
      if (this.loop && this.buffer && this.buffer.duration > 30) {
        const win = window as AudioPage;
        win.menuTrack = this;
        win.starts = (win.starts ?? 0) + 1;
      }
      return result;
    };
  });
  const music = () => page.evaluate(() => (window as AudioPage).menuTrack?.context.state);
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(button(page, "New Exhibition Game")).toBeVisible();
    await page.keyboard.press("Tab");
    await expect.poll(music).toBe("running");
    const track = await page.evaluate(() => {
      const audio = (window as AudioPage).menuTrack!.buffer!;
      return {
        duration: audio.duration,
        channels: audio.numberOfChannels,
        left: audio.getChannelData(0).some((v) => Math.abs(v) > 0.001),
        right: audio.getChannelData(1).some((v) => Math.abs(v) > 0.001),
      };
    });
    expect(track).toMatchObject({ channels: 2, left: true, right: true });
    expect(track.duration).toBeCloseTo(64, 1);
    expect(
      await page.evaluate(
        async () =>
          (await caches.keys()).length > 0 &&
          (
            await Promise.all(
              (await caches.keys()).map(async (k) =>
                (await (await caches.open(k)).keys()).some((r) => /homeScore-.*mp3/.test(r.url)),
              ),
            )
          ).some(Boolean),
      ),
    ).toBe(true);
    await open(page, "Help");
    await expect(page).toHaveURL(/\/help$/);
    await expect(heading(page, "How to Play")).toBeFocused();
    await expect.poll(music).toBe("running");
    await open(page, "Settings");
    const dialog = page.getByRole("region", { name: "Settings", exact: true });
    await button(dialog, "Mute Music").click();
    await expect.poll(music).toBe("suspended");
    await button(dialog, "Mute Music").click();
    await expect.poll(music).toBe("running");
    await page.keyboard.press("Escape");
    await open(page, "Teams");
    await expect.poll(music).toBe("running");
    await open(page, "Home");
    await button(page, "New Exhibition Game").click();
    await expect.poll(music).toBe("running");
    await page.getByRole("radio", { name: "Classic", exact: true }).check();
    await button(page, "Drop the puck").click();
    await expect.poll(music).toBe("suspended");
    await open(page, "Help");
    await expect(page.getByRole("dialog", { name: "How to Play" })).toBeVisible();
    await expect.poll(music).toBe("suspended");
    await page.keyboard.press("Escape");
    await button(page, "Home").click();
    await expect.poll(music).toBe("running");
    expect(await page.evaluate(() => (window as AudioPage).starts)).toBe(1);
  } finally {
    if (!page.isClosed()) await context.setOffline(false);
  }
});

test("home, support links, modal focus, remembered levels and missing links", async ({ page }) => {
  await page.goto("/");
  const exhibition = button(page, "New Exhibition Game");
  await expect(exhibition).toBeVisible();
  await expect(page.getByText("After a full game", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Games in progress" })).toHaveCount(0);
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "A Gumlark game" })).toHaveAttribute(
    "href",
    /^https:\/\/gumlark\.com/,
  );
  for (const [name, path] of [
    [/^Version /, "/help/whats-new"],
    ["Credits", "/credits"],
    ["Contact", "/contact"],
    ["How to Play", "/help"],
  ] as const) {
    const link = footer.getByRole("link", { name });
    await link.click();
    await expect(page).toHaveURL(new URL(path, page.url()).href);
    await page.goBack();
    await expect(exhibition).toBeVisible();
  }
  const settings = await open(page, "Settings");
  const dialog = page.getByRole("region", { name: "Settings", exact: true });
  const level = dialog.getByRole("slider", { name: "Music volume" });
  await level.press("End");
  await level.press("ArrowLeft");
  const saved = await level.inputValue();
  expect(Number(saved)).toBeGreaterThan(0);
  await button(dialog, "Mute Music").click();
  await expect(level).toHaveValue("0");
  await button(dialog, "Mute Music").click();
  await expect(level).toHaveValue(saved);
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  await page.reload();
  await expect(exhibition).toBeVisible();
  await open(page, "Settings");
  await expect(level).toHaveValue(saved);
  await page.keyboard.press("Escape");
  await page.goto("/not-a-destination");
  await expect(exhibition).toBeVisible();
  await page.goto("/teams/missing/edit");
  await expect(heading(page, "Team not found")).toBeVisible();
  await button(page, "Back to team list").click();
  await expect(clubs(page)).toHaveCount(2);
  await page.goto("/game/league/missing");
  await expect(heading(page, "League game unavailable")).toBeVisible();
  await button(page, "Your leagues").click();
  await expect(page).toHaveURL(/\/leagues$/);
  await page.goBack();
  await button(page, "Saved games").click();
  await expect(heading(page, "Saved games")).toBeVisible();
  await expect(page.getByText("No saved games yet.")).toBeVisible();
  await button(page, "New Exhibition Game").click();
  await expect(button(page, "Drop the puck")).toBeVisible();
  await fits(page);
});

test(
  "muted channel levels survive closing Settings and reloading",
  { tag: "@accessibility" },
  async ({ page }) => {
    await page.goto("/");
    await expect(button(page, "New Exhibition Game")).toBeVisible();
    const settings = await open(page, "Settings");
    const dialog = page.getByRole("region", { name: "Settings", exact: true });
    const music = dialog.getByRole("slider", { name: "Music volume" });
    const effects = dialog.getByRole("slider", { name: "Ice sounds and effects volume" });
    await music.press("End");
    await music.press("ArrowLeft");
    await expect(music).toHaveAttribute("aria-valuetext", "99%");
    await button(dialog, "Mute Music").press("Space");
    await expect(button(dialog, "Mute Music")).toHaveAttribute("aria-pressed", "true");
    await expect(button(dialog, "Mute Music")).toBeFocused();
    await expect(music).toHaveAttribute("aria-valuetext", "0%");
    await effects.press("Home");
    await effects.press("ArrowRight");
    await expect(effects).toHaveAttribute("aria-valuetext", "1%");
    await effects.press("Home");
    await page.keyboard.press("Escape");
    await expect(settings).toBeFocused();
    await open(page, "Settings");
    await button(dialog, "Mute Music").press("Enter");
    await expect(music).toHaveValue("99");
    await expect(effects).toHaveValue("0");
    await button(dialog, "Mute Music").click();
    await page.reload();
    await expect(button(page, "New Exhibition Game")).toBeVisible();
    await open(page, "Settings");
    await expect(music).toHaveValue("0");
    await button(dialog, "Mute Ice sounds").click();
    await expect(effects).toHaveAttribute("aria-valuetext", "1%");
    await button(dialog, "Mute Music").click();
    await expect(music).toHaveAttribute("aria-valuetext", "99%");
    await fits(page);
  },
);

test("muting still works with unavailable or damaged volume memory", async ({ page }) => {
  await page.goto("/");
  await expect(button(page, "New Exhibition Game")).toBeVisible();
  await open(page, "Settings");
  const dialog = page.getByRole("region", { name: "Settings", exact: true });
  const music = dialog.getByRole("slider", { name: "Music volume" });
  await music.press("End");
  await button(dialog, "Mute Music").click();
  await page.keyboard.press("Escape");
  await page.evaluate(() => localStorage.setItem("ice:settings:unmute:music", "Infinity"));
  await open(page, "Settings");
  await button(dialog, "Mute Music").click();
  await expect(music).toHaveValue("75");
  // Block only the channel memory. Ordinary preferences still persist in this context.
  await page.evaluate(() => {
    const read = Storage.prototype.getItem,
      write = Storage.prototype.setItem;
    const check = (key: string) => {
      if (key.startsWith("ice:settings:unmute:"))
        throw new DOMException("Storage unavailable", "SecurityError");
    };
    Storage.prototype.getItem = function (key) {
      check(key);
      return read.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      check(key);
      write.call(this, key, value);
    };
  });
  await music.press("ArrowLeft");
  await button(dialog, "Mute Music").click();
  await button(dialog, "Mute Music").click();
  await expect(music).toHaveValue("74");
  await button(dialog, "Mute Music").click();
  await page.keyboard.press("Escape");
  await open(page, "Settings");
  await button(dialog, "Mute Music").click();
  await expect(music).toHaveValue("74");
});

test("fresh seed, exact rematch and an archived club after deletion", async ({ page }) => {
  await page.goto("/exhibition/new");
  const seed = page.getByRole("textbox", { name: /Game seed/ });
  const firstSeed = await seed.inputValue();
  await open(page, "Home");
  await button(page, "New Exhibition Game").click();
  await expect(seed).not.toHaveValue(firstSeed);
  await seed.fill("frozen-archives");
  const label = (name: string) => page.getByRole("combobox", { name, exact: true });
  await expect(page.getByRole("radio", { name: "3D", exact: true })).toBeChecked();
  await page.getByRole("radio", { name: "Classic", exact: true }).check();
  await expect(page.getByRole("radio", { name: "Watch only" })).toBeChecked();
  await button(page, "Swap home and away").click();
  const away = label("Away club"),
    home = label("Home club");
  const team = await away.inputValue(),
    opponent = await home.inputValue();
  const title = (await away.locator("option:checked").innerText()).trim();
  const starter = label("Starting goalie").first();
  await starter.selectOption("19");
  const overtime = page.getByRole("checkbox", { name: "Playoff overtime" });
  await overtime.check();
  await button(page, "Drop the puck").click();
  await page.getByLabel("Game speed").selectOption("Instant");
  await expect(heading(page, "Final recap")).toBeVisible({ timeout: 45000 });
  await button(page, "Same matchup").click();
  await expect(seed).toHaveValue("frozen-archives");
  await expect(page.getByRole("radio", { name: "Classic", exact: true })).toBeChecked();
  await expect(away).toHaveValue(team);
  await expect(home).toHaveValue(opponent);
  await expect(starter).toHaveValue("19");
  await expect(overtime).toBeChecked();
  await expect(page.locator(".rink")).toHaveCount(0);
  await open(page, "Teams");
  const selected = clubs(page).filter({ has: button(page, "Open " + title) });
  await expect(selected).toContainText("23 players");
  const remove = selected.getByRole("button", { name: /^Delete / });
  await remove.click();
  await page.keyboard.press("Escape");
  await expect(remove).toBeFocused();
  await remove.click();
  await button(page.getByRole("alertdialog"), "Delete team").press("Enter");
  await expect(selected).toHaveCount(0);
  await open(page, "Home");
  await expect(page.getByText("Records & leaders", { exact: true })).toBeVisible();
  await page
    .locator(".home-links")
    .getByRole("button", { name: /Career Stats/ })
    .click();
  await expect(heading(page, "Team records")).toBeVisible();
  await label("Club").selectOption(team);
  await expect(heading(page, title)).toBeVisible();
  await expect(heading(page, "Club record")).toBeVisible();
  await expect(button(page, "Edit team")).toHaveCount(0);
  await page.reload();
  await expect(heading(page, title)).toBeVisible();
  await fits(page);
});

test("an unreadable roster is protected and the next draft remains editable", async ({ page }) => {
  // Only this clean test context gets an incompatible first team snapshot.
  await page.addInitScript(() => {
    for (const op of ["add", "put"] as const) {
      const original = IDBObjectStore.prototype[op];
      IDBObjectStore.prototype[op] = function (...args) {
        if (args[0]?.id === "teams" && !sessionStorage.getItem("test:bad-team")) {
          sessionStorage.setItem("test:bad-team", "injected");
          args[0] = { ...args[0], value: '[{"name":"Old roster"}]' };
        }
        return Reflect.apply(original, this, args);
      };
    }
  });
  await page.goto("/exhibition/new");
  await expect(button(page, "Drop the puck")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("alert").filter({ hasText: /incompatible format/ })).toBeVisible();
  await expect(heading(page, "Two clubs needed")).toBeVisible();
  await expect(button(page, "Drop the puck")).toHaveCount(0);
  await button(page, "Create new team").click();
  const name = page.getByLabel("Team name", { exact: true });
  await name.fill("Glacier Tempest");
  await button(page, "Make the whole team for me").click();
  await button(page, "Save team").click();
  await expect(page.getByRole("alert").filter({ hasText: /draft remains open/i })).toBeFocused();
  await expect(name).toBeEditable();
  await page.reload();
  await expect(name).toHaveValue("Glacier Tempest");
  await expect(page.getByRole("alert").filter({ hasText: /incompatible format/ })).toBeVisible();
});

test("an empty club library stays empty and leads back to creation", async ({ page }) => {
  await page.goto("/teams");
  await expect(clubs(page)).toHaveCount(2);
  for (const remaining of [1, 0]) {
    await clubs(page)
      .first()
      .getByRole("button", { name: /^Delete / })
      .click();
    await button(page.getByRole("alertdialog"), "Delete team").press("Enter");
    await expect(clubs(page)).toHaveCount(remaining);
  }
  await expect(heading(page, "Your first club")).toBeVisible();
  await open(page, "Home");
  await button(page, "New Exhibition Game").click();
  await expect(heading(page, "Two clubs needed")).toBeVisible();
  await expect(button(page, "Drop the puck")).toHaveCount(0);
  await page.reload();
  await expect(heading(page, "Two clubs needed")).toBeVisible();
  await button(page, "Create new team").click();
  await expect(page.getByLabel("Team name", { exact: true })).toBeVisible();
  await fits(page);
});

test(
  "typing stays visible when a phone keyboard shrinks the editor",
  { tag: "@accessibility" },
  async ({ page }) => {
    const visible = async (field: Locator) => {
      await expect(field).toBeFocused();
      await expect
        .poll(() =>
          field.evaluate((el) => {
            const box = el.getBoundingClientRect();
            const view = window.visualViewport!;
            return (
              box.top >= view.offsetTop &&
              box.bottom <= view.offsetTop + view.height &&
              document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) === el
            );
          }),
        )
        .toBe(true);
      await fits(page);
    };
    // Keep the same focus. A click or manual scroll here would mask a covered field.
    const type = async (field: Locator) => {
      await visible(field);
      await page.keyboard.press("End");
      await page.keyboard.type("X");
      await visible(field);
      await page.keyboard.press("Backspace");
    };
    await page.setViewportSize({ width: 320, height: 680 });
    await page.goto("/teams/new");
    const name = page.getByLabel("Team name", { exact: true });
    await name.fill("Cedar Owls");
    await button(page, "Make the whole team for me").click();
    await name.focus();
    await page.setViewportSize({ width: 320, height: 410 });
    await type(name);
    await page.setViewportSize({ width: 390, height: 844 });
    await button(page, "Review 23 players").click();
    await page.locator(".club-open").first().click();
    const player = page.getByLabel("Player name");
    await player.fill("Ash Cedar");
    await page.setViewportSize({ width: 390, height: 410 });
    await type(player);
    await page.setViewportSize({ width: 390, height: 844 });
    await visible(player);
    // Some phones resize only the visual viewport. Simulate the keyboard
    // while leaving innerHeight and all height media queries unchanged.
    await page.evaluate(() => {
      const view = window.visualViewport!;
      Object.defineProperty(view, "height", { configurable: true, value: 325 });
      view.dispatchEvent(new Event("resize"));
    });
    await type(player);
  },
);

test("a short roster can be filled from the list without disturbing the dressed lineup", async ({
  page,
}) => {
  await page.goto("/teams");
  const club = clubs(page).first();
  await button(club, "Edit").click();
  await button(page, "Review 23 players").click();
  const lineup = page.locator(".club-open");
  const starters = () =>
    lineup.evaluateAll((buttons) => buttons.slice(0, 20).map((b) => b.getAttribute("data-person")));
  await expect(lineup).toHaveCount(23);
  const before = await starters();
  expect(new Set(before).size).toBe(20);
  await lineup.last().click();
  await button(page, "Remove player").click();
  await button(page.getByRole("alertdialog"), "Remove player").press("Enter");
  await expect(lineup).toHaveCount(22);
  await button(page, "Save team").click();
  await expect(club).toContainText("22 players");
  await button(club, "Fill to 23").click();
  await expect(club).toContainText("23 players");
  await page.reload();
  await button(club, "Edit").click();
  await button(page, "Review 23 players").click();
  await expect(lineup).toHaveCount(23);
  expect(await starters()).toEqual(before);
});

test("active clubs protect the roster, retain a changed logo and unlock after a final", async ({
  page,
}) => {
  test.setTimeout(270000);
  await page.goto("/leagues/new");
  await button(page, "Final").click();
  await button(page, "Next").click();
  await page.getByText("Advanced options", { exact: true }).click();
  await page.getByLabel("Master seed", { exact: true }).fill("cup-record");
  await button(page, "Next").click();
  await page.getByLabel("League name").fill("December Cup");
  await button(page, "Create League").click();
  await expect(button(page, "Simulate all the games left")).toBeVisible();
  await open(page, "Teams");
  const active = clubs(page).filter({ hasText: "In season" });
  await expect(active).toHaveCount(8);
  const first = active.first();
  const name = await first.locator(".club-identity").getAttribute("aria-label");
  const identity = button(page, name!);
  await expect(first.getByRole("button", { name: /^Delete / })).toBeDisabled();
  await identity.click();
  await expect(page.getByText(/In season. You can update/)).toBeVisible();
  await expect(page.getByLabel("Team name", { exact: true })).toHaveCount(0);
  await expect(button(page, "Next")).toHaveCount(0);
  const crestTab = page.getByRole("tab", { name: "Logo" });
  await crestTab.click();
  const choice = page.locator(".crest-picks").getByRole("button", { pressed: false }).first();
  const crest = await choice.innerText();
  await choice.click();
  await button(page, "Save team").click();
  await expect(identity).toBeVisible();
  await page.reload();
  await identity.click();
  await crestTab.click();
  await expect(page.locator(".crest-picks").getByRole("button", { pressed: true })).toHaveText(
    crest,
  );
  await open(page, "Home");
  await page.getByRole("button", { name: /^Continue December Cup\b/ }).click();
  await button(page, "Simulate all the games left").click();
  await button(page, "Start simulation").press("Enter");
  await expect(button(page, "Schedule and box scores")).toBeVisible({ timeout: 190000 });
  const champion = await page
    .getByText(/Season 1 champions/)
    .locator("..")
    .getByRole("heading")
    .textContent();
  await open(page, "Home");
  await expect(button(page, "Start a League")).toBeVisible();
  const recent = page.getByRole("region", { name: "Most recent champion" });
  await expect(recent).toContainText(champion!.trim());
  await expect(recent).toContainText("December Cup");
  await page.reload();
  await recent.getByRole("button").click();
  await expect(heading(page, champion!.trim())).toBeVisible();
  await open(page, "Leagues");
  await expect(heading(page, "Your champions")).toBeVisible();
  await expect(page.locator(".season-banner")).toContainText("December Cup");
  await page.locator(".season-banner").click();
  await expect(heading(page, champion!.trim())).toBeVisible();
  await open(page, "Career Stats");
  await heading(page, "Game log").locator("../..").getByRole("button").first().click();
  await expect(heading(page, "Box score")).toBeVisible();
  const box = page.url();
  await page.goto(box.replace("/stats/game/", "/game/league/"));
  await expect(heading(page, "Game complete")).toBeVisible();
  await button(page, "Box score").click();
  await expect(page).toHaveURL(box);
  await open(page, "Teams");
  await expect(active).toHaveCount(0);
  await identity.click();
  const input = page.getByLabel("Team name", { exact: true });
  await expect(input).toBeEditable();
  await expect(button(page, "Make the whole team for me")).toHaveCount(0);
  await input.fill("Northlight");
  await button(page, "Save team").click();
  await expect(page.getByRole("button", { name: /^Open .*Northlight$/ })).toBeVisible();
  await fits(page);
});
