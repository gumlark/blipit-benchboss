import { chooseWinterSeed } from "./fixtures/exhibition";
import { expect, test, type Page } from "@playwright/test";

type Notice = {
  tag: string;
  body: string;
  actions: { action: string }[];
  data: { owner: string };
};
type Probe = { grants: number; local: number; sent: Notice[]; retired: string[] };
declare global {
  interface Window {
    decisionProbe: Probe;
  }
}

const button = (p: Page, name: string) => p.getByRole("button", { name, exact: true }).first();
const state = (p: Page) => p.evaluate(() => window.decisionProbe);
const hide = (p: Page, hidden: boolean) =>
  p.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

async function launch(p: Page, enable = false) {
  await p.goto("/exhibition/new");
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await hide(p, false);
  if (enable) {
    const more = button(p, "More pages and settings");
    if (await more.isVisible()) await more.click();
    await button(p, "Settings").click();
    await button(p, "Enable decision alerts").click();
    await expect(button(p, "Disable decision alerts")).toBeVisible();
    await button(p, "Close").click();
  }
  await chooseWinterSeed(p);
  await p.getByRole("radio", { name: /^Away \(/ }).check();
  await p.getByRole("radio", { name: "Classic", exact: true }).check();
  await button(p, "Drop the puck").click();
  await expect(button(p, "Press high")).toBeVisible();
  expect((await state(p)).sent).toHaveLength(0);
  expect((await state(p)).local).toBe(0);
  await hide(p, true);
}

test("@accessibility two hidden games can answer the same decision independently", async ({
  context,
  page,
}) => {
  // Exercise the production worker, MessageChannel and WindowClient IDs.
  // Replace only the system notification surface and visibility signal.
  await context.addInitScript(() => {
    const probe: Probe = { grants: 0, local: 0, sent: [], retired: [] };
    window.decisionProbe = probe;
    Object.defineProperty(window, "Notification", {
      value: class {
        static permission = "granted";
        static maxActions = 2;
        static async requestPermission() {
          probe.grants++;
          return "granted";
        }
        constructor() {
          probe.local++;
        }
        close() {}
      },
    });
    Object.defineProperties(ServiceWorkerRegistration.prototype, {
      showNotification: {
        value: async (_title: string, options: Notice) => {
          probe.sent.push(options);
        },
      },
      getNotifications: {
        value: async ({ tag }: { tag: string }) => [{ tag, close: () => probe.retired.push(tag) }],
      },
    });
  });
  // An OS grant alone must not opt a manager in.
  await launch(page);
  await hide(page, false);
  await button(page, "STS bench").click();
  const side = page.getByRole("combobox", { name: "Manager Mode", exact: true });
  await expect(side).toBeDisabled();
  const handoff = button(page, "Keep current and hand both benches to AI");
  await handoff.focus();
  await handoff.press("Enter");
  await expect(side).toHaveValue("-1");
  await expect(side).toBeFocused();
  await button(page, "Close").click();
  await expect(button(page, "Press high")).toBeHidden();
  expect(await state(page)).toEqual({ grants: 0, local: 0, sent: [], retired: [] });

  await launch(page, true);
  await expect.poll(async () => (await state(page)).sent.length).toBe(1);
  const retired = (await state(page)).sent[0];
  await hide(page, false);
  await expect.poll(async () => (await state(page)).retired).toEqual([retired.tag]);
  await expect(button(page, "Press high")).toBeVisible();
  await hide(page, true);
  await expect.poll(async () => (await state(page)).sent.length).toBe(2);
  const other = await context.newPage();
  await launch(other);
  await expect.poll(async () => (await state(other)).sent.length).toBe(1);
  const first = await state(page),
    second = await state(other);
  expect(first.grants).toBe(1);
  expect(second.grants).toBe(0);
  expect(first.local + second.local).toBe(0);
  const a = first.sent[1],
    b = second.sent[0];
  expect(a.tag).not.toBe(retired.tag);
  expect(a.data.owner).not.toBe(b.data.owner);
  expect(a.tag).not.toBe(b.tag);
  expect(a.body).toContain("Press high");
  expect(a.actions.map((item) => item.action)).toEqual(["accept", "keep"]);
  const worker = context.serviceWorkers().find((w) => w.url().endsWith("/sw.js"));
  if (!worker) throw Error("No active game worker");
  const reply = (notice: Notice, action: string) =>
    worker.evaluate(
      async ({ notice, action }) => {
        const pending: Promise<unknown>[] = [];
        const event = Object.assign(new Event("notificationclick"), {
          notification: { ...notice, close() {} },
          action,
          waitUntil: (work: Promise<unknown>) => pending.push(work),
        });
        self.dispatchEvent(event);
        await Promise.all(pending);
      },
      { notice, action },
    );
  await reply(retired, "keep");
  await expect(button(page, "Press high")).toBeVisible();
  await reply(a, "accept");
  await expect(button(page, "Press high")).toBeHidden();
  await reply(a, "keep");
  await expect(button(other, "Press high")).toBeVisible();
  await reply(b, "keep");
  await expect(button(other, "Press high")).toBeHidden();
  for (const [p, notice, forecheck] of [
    [page, a, "3"],
    [other, b, "2"],
  ] as const) {
    await expect
      .poll(async () => (await state(p)).retired)
      .toEqual(p === page ? [retired.tag, notice.tag] : [notice.tag]);
    await hide(p, false);
    await button(p, "STS bench").click();
    await expect(p.getByLabel("Forecheck")).toHaveValue(forecheck);
    await button(p, "Close").click();
  }
});
