import type { Game } from "@blipit/engine";

const ownerRequest = "ice:decision-owner";
const kind = "ice:decision";
type Ticket = {
  kind: typeof kind;
  owner: string;
  request: string;
};
const tagFor = (request: string) => "ice-decision-" + request;

// A browser may have two games in different tabs, even at the same URL.
// Bind each notification to the emitting WindowClient. Never open a fresh
// game or pick a tab based on a URL, focus order or shared game identifier.
export function handleDecisionOwner(event: ExtendableMessageEvent) {
  const sender = event.source;
  if (event.data !== ownerRequest || !sender || !("id" in sender) || sender.type !== "window")
    return;
  event.ports[0]?.postMessage(sender.id);
}

export function handleNotificationClick(event: NotificationEvent) {
  const { data, tag } = event.notification;
  event.notification.close();
  if (
    data?.kind !== kind ||
    typeof data.owner !== "string" ||
    !data.owner ||
    typeof data.request !== "string" ||
    !data.request ||
    tag !== tagFor(data.request)
  )
    return;
  if (event.action && event.action !== "accept" && event.action !== "keep") return;
  const { clients } = globalThis as unknown as ServiceWorkerGlobalScope;
  event.waitUntil(
    clients
      .get(data.owner)
      .then(async (client) => {
        if (!client || client.type !== "window") return;
        if (event.action) {
          client.postMessage({ ...data, action: event.action });
        } else await (client as WindowClient).focus();
      })
      .catch(() => {
        // The owner may already be gone, or focus may be disallowed.
      }),
  );
}

function identify(worker: ServiceWorker) {
  return new Promise<string>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    // An older worker can still control the page during an app update.
    const timer = setTimeout(() => finish(""), 1200);
    function finish(id: string) {
      clearTimeout(timer);
      port1.close();
      resolve(id);
    }
    port1.onmessage = ({ data }) => finish(typeof data === "string" ? data : "");
    try {
      worker.postMessage(ownerRequest, [port2]);
    } catch {
      finish("");
    }
  });
}

export function requestDecisionAlert(
  g: Game,
  detail: string,
  onAnswer: (accept: boolean) => void,
): () => void {
  const { id, prompt, tick, managed } = g;
  if (
    !prompt ||
    managed < 0 ||
    typeof Notification === "undefined" ||
    Notification.permission !== "granted"
  )
    return () => {};
  const request = crypto.randomUUID();
  const tag = tagFor(request);
  const title = "BlipIt Hockey Dynasty · " + prompt;
  const tap = detail + " Tap to open your bench and decide.";
  let disposed = false;
  let local: Notification | undefined;
  let persistent: ServiceWorkerRegistration | undefined;
  let unlisten: (() => void) | undefined;
  const current = () =>
    !disposed && g.id === id && g.prompt === prompt && g.tick === tick && g.managed === managed;
  const dismiss = async () => {
    if (!persistent) return;
    try {
      for (const note of await persistent.getNotifications({ tag })) {
        if (note.tag === tag) note.close();
      }
    } catch {
      // Some mobile browsers support showing but not enumerating notices.
    }
  };
  function cancel() {
    if (disposed) return;
    disposed = true;
    unlisten?.();
    local?.close();
    void dismiss();
  }
  function fallback() {
    if (!current()) return;
    try {
      local = new Notification(title, { body: tap, tag });
      local.onclick = () => {
        if (current()) window.focus();
      };
    } catch {
      // The in-game decision and its chime still work.
    }
  }
  async function send() {
    try {
      const service = navigator.serviceWorker;
      const reg = await service?.getRegistration();
      if (!current()) return;
      const worker = reg?.active;
      if (!reg || !worker || !reg.showNotification) return fallback();
      const owner = await identify(worker);
      if (!current()) return;
      if (!owner) return fallback();
      const data: Ticket = { kind, owner, request };
      const pair = (Notification as typeof Notification & { maxActions?: number }).maxActions;
      const buttons = (pair ?? 0) >= 2;
      const receive = (event: MessageEvent) => {
        const reply = event.data;
        if (
          !current() ||
          event.source !== worker ||
          reply?.kind !== kind ||
          reply.owner !== owner ||
          reply.request !== request ||
          (reply.action !== "accept" && reply.action !== "keep")
        )
          return;
        cancel();
        onAnswer(reply.action === "accept");
      };
      if (buttons) {
        service.addEventListener("message", receive);
        unlisten = () => service.removeEventListener("message", receive);
      }
      const options = {
        body: buttons ? detail + " Answer here while the game stays open, or tap to return." : tap,
        tag,
        data,
        ...(buttons && {
          actions: [
            { action: "accept", title: "Apply change" },
            { action: "keep", title: "Keep current" },
          ],
        }),
      };
      await reg.showNotification(title, options);
      persistent = reg;
      if (!current()) await dismiss();
    } catch {
      unlisten?.();
      fallback();
    }
  }
  void send();
  return cancel;
}
