import { createAnalytics } from "@gumlark/blipit-core/analytics";
import { createConsent } from "@gumlark/blipit-core/consent";
import type { VisitEvent, VisitSource } from "@gumlark/blipit-core/posthog";
import { installUsage, control, count, type Notice } from "../../src/usage";
import { eligible, routeFor } from "../../src/usagePolicy";
import { mountChoice } from "./choice";
import { version } from "../../package.json";

// Public ingestion token from the BlipIt project (838286). No read credentials.
const project = {
  token: "phc_pC9XQ76zTjScuCgCTkqQwDXkstPrCjUSwqikErRgNnn9",
  server: "https://e.gumlark.com",
};

function environment(win: Window) {
  try {
    const n = win.navigator as Navigator & { globalPrivacyControl?: boolean };
    const query = new URLSearchParams(win.location.search);
    if (query.getAll("count").some((v) => v === "off" || v === "test"))
      win.sessionStorage.setItem("blipit:count", "off");
    return eligible({
      host: win.location.host,
      protocol: win.location.protocol,
      online: n.onLine,
      automated: n.webdriver,
      agent: n.userAgent,
      dnt: n.doNotTrack,
      gpc: n.globalPrivacyControl === true,
      excluded: !!win.sessionStorage.getItem("blipit:count"),
      build: import.meta.env.PROD,
    });
  } catch {
    return;
  }
}

// Deliberately outside the shipped entry points until policy and server approval.
export function mountCounts(win: Window) {
  if (!environment(win)) return;
  const consent = createConsent(win, { mode: "counts", enabled: true });
  let stopped = false;
  let sequence = 0;
  let visitor = "";
  let visit = "";
  let route = routeFor(win.location.pathname);
  let deliver: ((event: VisitEvent) => void) | undefined;
  let connected = false;
  const allowed = () =>
    !stopped &&
    consent.read() === "yes" &&
    environment(win) === "production" &&
    !!route &&
    !!routeFor(win.location.pathname);
  const send = (event: string, details: object) => {
    if (!deliver || !visitor || !route || !allowed()) return;
    deliver({
      event,
      distinct_id: visitor,
      properties: {
        ...details,
        app: "benchboss",
        sport: "hockey",
        environment: "production",
        version,
        $session_id: visit,
        $pathname: route.path,
        $current_url: "https://benchboss.blipit.net" + route.path,
      },
    });
  };
  const source: VisitSource = Object.assign(
    (name: string) => {
      if (name === "$pageview") send("$pageview", {});
    },
    {
      project,
      canSend: () => !!visitor && allowed(),
      attach(fn: (event: VisitEvent) => void) {
        deliver = fn;
      },
      follow() {},
      visit: "",
      tabId: "",
    },
  );
  Object.defineProperties(source, { visit: { get: () => visit }, tabId: { get: () => visitor } });
  const shared = createAnalytics({
    app: "benchboss",
    enabled: allowed,
    send: ({ name, details }) => send(name === "screen_viewed" ? "$pageview" : name, details),
  });
  const page = () => {
    if (route) shared("screen_viewed", { screen: route.screen });
  };
  async function refresh() {
    const revision = ++sequence;
    visitor = visit = "";
    source.onForget?.();
    if (!allowed()) return;
    if (!connected) {
      const { createPostHogClient } = await import("@gumlark/blipit-core/posthog");
      if (revision !== sequence || !allowed()) return;
      createPostHogClient({
        page: () => "https://benchboss.blipit.net" + (route?.path ?? "/"),
      }).connect(source);
      connected = true;
    }
    if (revision !== sequence || !allowed()) return;
    visitor = win.crypto.randomUUID();
    visit = win.crypto.randomUUID();
    page();
    const timing = win.performance.getEntriesByType("navigation")[0];
    if (timing && timing.duration > 0)
      count(
        timing.duration < 1000 ? "load_fast" : timing.duration < 3000 ? "load_medium" : "load_slow",
      );
  }
  const update = () => {
    void refresh().catch(() => {
      visitor = visit = "";
    });
  };
  const unsubscribe = consent.subscribe(update);
  const click = (event: MouseEvent) => {
    if (!(event.target instanceof Element) || !event.isTrusted) return;
    const target = event.target.closest("button[data-testid],a[data-testid]");
    if (target) control(target.getAttribute("data-testid") ?? "");
  };
  const failure = () => count("script_error");
  const rejected = () => count("promise_error");
  function report(item: Notice) {
    if (item.kind === "page") {
      route = item.route;
      if (visitor) page();
      else if (allowed()) update();
      return;
    }
    if (!visitor || !allowed()) return;
    switch (item.kind) {
      case "action":
        if (item.code === "editor_saved" || item.code === "editor_created")
          shared("team_saved", { how: item.code === "editor_created" ? "new" : "edit" });
        else send("hockey_action", { action: item.code });
        break;
      case "control":
        if (item.control === "gumlark") shared("link_clicked", { link: "gumlark" });
        else send("hockey_control", { control: item.control });
        break;
      case "league_finished":
        shared(item.kind, { teams: item.teams, games: item.games });
        break;
      case "league_started":
        send("hockey_league_started", { teams: item.teams, games: item.games });
        break;
      case "game_started":
      case "game_finished":
        send("hockey_" + item.kind, item.details);
        break;
    }
  }
  const detach = installUsage({
    report,
    mount: (host, settings) => mountChoice(host, settings, consent),
  });
  win.addEventListener("click", click, true);
  win.addEventListener("error", failure);
  win.addEventListener("unhandledrejection", rejected);
  update();
  return () => {
    stopped = true;
    sequence++;
    detach();
    unsubscribe();
    consent.dispose();
    source.onForget?.();
    win.removeEventListener("click", click, true);
    win.removeEventListener("error", failure);
    win.removeEventListener("unhandledrejection", rejected);
  };
}
