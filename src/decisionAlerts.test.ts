import { afterEach, expect, it, vi } from "vitest";
import { start } from "@blipit/engine";
import { makeLeague } from "@blipit/league";
import {
  handleDecisionOwner,
  handleNotificationClick,
  requestDecisionAlert,
} from "./decisionAlerts";

afterEach(() => {
  vi.unstubAllGlobals();
});

type Notice = {
  body: string;
  tag: string;
  data: { kind: string; request: string; owner: string };
  actions?: { action: string; title: string }[];
};

function setup() {
  const [a, b] = makeLeague("alerts");
  const game = start(a, b, "cold", { managed: 0 });
  game.prompt = "Penalty kill";
  const answer = vi.fn(),
    focus = vi.fn(),
    close = vi.fn();
  const local: Alert[] = [];
  class Alert {
    static maxActions = 2;
    static permission = "granted";
    static requestPermission = vi.fn();
    onclick?: () => void;
    close = vi.fn();
    constructor(
      readonly title: string,
      readonly options: NotificationOptions,
    ) {
      local.push(this);
    }
  }
  const page = {
    id: "tab-one",
    type: "window",
    focus,
    postMessage: vi.fn((data: unknown) => deliver(data)),
  };
  const get = vi.fn(async (id: string) => (id === page.id ? page : undefined));
  const worker = {
    postMessage(data: string, ports: MessagePort[]) {
      handleDecisionOwner({ source: page, data, ports } as unknown as ExtendableMessageEvent);
    },
  };
  const show = vi
    .fn<(title: string, options: Notice) => Promise<void>>()
    .mockResolvedValue(undefined);
  const registration = {
    active: worker,
    showNotification: show,
    getNotifications: vi.fn(async ({ tag }: { tag: string }) => [
      { tag, close },
      { tag: "unrelated", close },
    ]),
  };
  const service = Object.assign(new EventTarget(), {
    getRegistration: vi.fn(async () => registration),
  });
  const tab = Object.assign(new EventTarget(), { hidden: true });
  const hide = (hidden: boolean) => {
    tab.hidden = hidden;
    tab.dispatchEvent(new Event("visibilitychange"));
  };
  function deliver(data: unknown, source: object = worker) {
    const event = Object.assign(new Event("message"), { data, source });
    service.dispatchEvent(event);
  }
  vi.stubGlobal("navigator", { serviceWorker: service });
  vi.stubGlobal("document", tab);
  vi.stubGlobal("window", { focus });
  vi.stubGlobal("Notification", Alert);
  vi.stubGlobal("clients", { get });
  const open = async (nth = 0) => {
    const stop = requestDecisionAlert(game, "Protect the slot", answer);
    await vi.waitFor(() => expect(show.mock.calls.length).toBeGreaterThan(nth), { interval: 5 });
    const note = show.mock.calls[nth][1];
    return { stop, note };
  };
  return {
    open,
    worker,
    deliver,
    game,
    get,
    page,
    service,
    hide,
    tab,
    Alert,
    local,
    answer,
    focus,
    close,
    show,
  };
}

it("alerts only while hidden and rejects a retired ticket for the same prompt", async () => {
  const { game, hide, service, show, close, answer, local } = setup();
  hide(false);
  const stop = requestDecisionAlert(game, "Penalty kill", answer);
  hide(false);
  expect(service.getRegistration).not.toHaveBeenCalled();
  expect(local).toHaveLength(0);
  hide(true);
  hide(true);
  await vi.waitFor(() => expect(show).toHaveBeenCalledOnce(), { interval: 5 });
  const first = show.mock.calls[0][1];
  hide(false);
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce(), { interval: 5 });
  hide(true);
  await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(2), { interval: 5 });
  const second = show.mock.calls[1][1];
  expect(first.tag).not.toBe(second.tag);
  await click(first, "accept");
  expect(answer).not.toHaveBeenCalled();
  await click(second, "keep");
  expect(answer).toHaveBeenCalledWith(false);
  hide(false);
  hide(true);
  expect(service.getRegistration).toHaveBeenCalledTimes(2);
  expect(close).toHaveBeenCalledTimes(2);
  stop();
});

it("cancels registration, worker identification and desktop fallback on return", async () => {
  const { game, hide, show, worker, local, answer, service } = setup();
  const stop = requestDecisionAlert(game, "Late", answer);
  hide(false);
  await Promise.resolve();
  const post = vi.spyOn(worker, "postMessage").mockImplementationOnce(() => {});
  hide(true);
  await vi.waitFor(() => expect(post).toHaveBeenCalledOnce(), { interval: 5 });
  hide(false);
  await Promise.resolve();
  expect(show).not.toHaveBeenCalled();
  expect(local).toHaveLength(0);
  service.getRegistration.mockRejectedValueOnce(Error("Offline"));
  hide(true);
  await vi.waitFor(() => expect(local).toHaveLength(1), { interval: 5 });
  hide(false);
  expect(local[0].close).toHaveBeenCalledOnce();
  game.tick++;
  hide(true);
  expect(service.getRegistration).toHaveBeenCalledTimes(3);
  stop();
});

it("unregisters on unmount before a foreground decision is hidden", () => {
  const { game, hide, tab, answer, service } = setup();
  hide(false);
  const remove = vi.spyOn(tab, "removeEventListener");
  requestDecisionAlert(game, "Visible", answer)();
  expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  hide(true);
  expect(service.getRegistration).not.toHaveBeenCalled();
});

async function click(options: Notice, action: string) {
  let resolving: Promise<unknown> | undefined;
  const close = vi.fn();
  handleNotificationClick({
    notification: { ...options, close },
    action,
    waitUntil: (done: Promise<unknown>) => {
      resolving = done;
    },
  } as unknown as NotificationEvent);
  expect(close).toHaveBeenCalledOnce();
  await resolving;
}

it.each([
  ["accept", true],
  ["keep", false],
] as const)("answers %s once in the issuing tab", async (action, result) => {
  const { open, answer, focus, close, get, Alert } = setup();
  const { stop, note } = await open();
  expect(note.actions?.map((x) => x.action)).toEqual(["accept", "keep"]);
  expect(note.body).toContain("Protect the slot");
  await click(note, action);
  await click(note, action);
  stop();
  expect(get).toHaveBeenCalledWith("tab-one");
  expect(answer).toHaveBeenCalledOnce();
  expect(answer).toHaveBeenCalledWith(result);
  expect(close).toHaveBeenCalledOnce();
  expect(focus).not.toHaveBeenCalled();
  expect(Alert.requestPermission).not.toHaveBeenCalled();
});

it("never sends a stale alert to a new prompt, including a repeated decision", async () => {
  const { open, deliver, answer, game, page } = setup();
  const old = await open();
  old.stop();
  const { note, stop } = await open(1);
  expect(old.note.tag).not.toEqual(note.tag);
  await click(old.note, "accept");
  const data = { ...note.data, action: "accept" };
  deliver(data, {});
  deliver({ ...data, owner: "another tab" });
  deliver({ ...data, action: "unknown" });
  game.tick++;
  deliver(data);
  game.tick--;
  game.managed = 1;
  deliver(data);
  game.managed = 0;
  game.prompt = "Power play";
  deliver(data);
  game.prompt = "Penalty kill";
  const posts = page.postMessage.mock.calls.length;
  await click({ ...note, tag: old.note.tag }, "accept");
  await click(note, "unknown");
  await click({ ...note, data: { ...note.data, owner: "closed" } }, "accept");
  expect(page.postMessage).toHaveBeenCalledTimes(posts);
  expect(answer).not.toHaveBeenCalled();
  await click(note, "keep");
  expect(answer).toHaveBeenCalledOnce();
  expect(answer).toHaveBeenCalledWith(false);
  stop();
});

it("uses tap-to-focus when the device cannot present two choices", async () => {
  const { Alert, open, focus, answer } = setup();
  Alert.maxActions = 1;
  const { note, stop } = await open();
  expect(note.actions).toBeUndefined();
  expect(note.body).toContain("Tap to open your bench");
  await click(note, "");
  await click(note, "accept");
  expect(focus).toHaveBeenCalledOnce();
  expect(answer).not.toHaveBeenCalled();
  stop();
});

it("retires a notification that finishes showing after the decision", async () => {
  const { open, show, close, answer } = setup();
  const completion = Promise.withResolvers<void>();
  show.mockReturnValueOnce(completion.promise);
  const { note, stop } = await open();
  stop();
  expect(close).not.toHaveBeenCalled();
  completion.resolve();
  await click(note, "accept");
  expect(answer).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(close).toHaveBeenCalledOnce(), { interval: 5 });
});

it("falls back to desktop focus on worker failure and unregisters responses", async () => {
  const { open, show, local, focus, answer } = setup();
  show.mockRejectedValueOnce(new Error("worker unavailable"));
  const { note, stop } = await open();
  expect(local).toHaveLength(1);
  local[0].onclick?.();
  stop();
  local[0].onclick?.();
  await click(note, "accept");
  expect(local[0].close).toHaveBeenCalledOnce();
  expect(focus).toHaveBeenCalledOnce();
  expect(answer).not.toHaveBeenCalled();
});

it("does not request permissions, notify inactive managers or post after cancellation", async () => {
  const { Alert, service, answer, game, show, local } = setup();
  Alert.permission = "denied";
  requestDecisionAlert(game, "", answer)();
  Alert.permission = "granted";
  game.managed = -1;
  requestDecisionAlert(game, "", answer)();
  expect(service.getRegistration).not.toHaveBeenCalled();
  game.managed = 0;
  requestDecisionAlert(game, "", answer)();
  await Promise.resolve();
  expect(Alert.requestPermission).not.toHaveBeenCalled();
  expect(show).not.toHaveBeenCalled();
  expect(local).toHaveLength(0);
});
