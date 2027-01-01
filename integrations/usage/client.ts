import { createAnalytics } from "@gumlark/blipit-core/analytics";
import { startVisits, maskText, maskAttribute, type Reporter } from "@gumlark/blipit-core/visits";
import { installUsage, control, count, type Notice } from "../../src/usage";
import { eligible, routeFor } from "../../src/usagePolicy";
import { mountChoice } from "./choice";
import * as webAnalytics from "@vercel/analytics";
import { version } from "../../package.json";

// Public ingestion token from BlipIt project 838286. Never used for reading data.
const project = {
  token: "phc_pC9XQ76zTjScuCgCTkqQwDXkstPrCjUSwqikErRgNnn9",
  server: "https://e.gumlark.com",
};
export type Gates = { enabled: boolean; profiles: boolean; recording: boolean; vercel: boolean };

function environment(win: Window, forChoice = false) {
  try {
    const n = win.navigator as Navigator & { globalPrivacyControl?: boolean };
    const query = new URLSearchParams(win.location.search);
    if (query.getAll("count").some((v) => v === "off" || v === "test"))
      win.sessionStorage.setItem("blipit:count", "off");
    return eligible({
      host: win.location.host,
      protocol: win.location.protocol,
      online: forChoice || n.onLine,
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

export function mountReports(win: Window, gates: Gates) {
  // An offline launch must still allow someone to withdraw through Settings.
  if (!gates.enabled || !environment(win, true) || !routeFor(win.location.pathname)) return;
  const pageOf = (path: string) => routeFor(path)?.path ?? null;
  const filter = startVisits(win, {
    host: win.location.hostname,
    project,
    game: "benchboss",
    version,
    enabled: gates.enabled,
    profiles: gates.profiles,
    recording: gates.profiles && gates.recording,
    pageOf,
  });
  const active = win.blipitReport;
  if (!active || active.isTest || active.environment !== "production") return;
  const reporter: Reporter = active;
  let route = routeFor(win.location.pathname);
  let stopped = false;
  const permitted = () =>
    !stopped &&
    environment(win) === "production" &&
    !!route &&
    !!pageOf(win.location.pathname) &&
    reporter.canSend();
  const totals = new Map<string, number>();
  function send(name: string, properties: object) {
    if (!permitted() || !route) return;
    const prior = totals.get(name) ?? 0;
    if (prior >= 1000) return;
    totals.set(name, prior + 1);
    reporter(
      name,
      { ...properties, app: "benchboss", sport: "hockey", environment: "production" },
      route.path,
    );
  }
  const shared = createAnalytics({
    app: "benchboss",
    enabled: permitted,
    send: ({ name, details }) => send(name === "screen_viewed" ? "$pageview" : name, details),
  });
  let sdk:
    | ReturnType<typeof import("@gumlark/blipit-core/posthog").createPostHogClient<Reporter>>
    | undefined;
  let recordingAs: string | undefined;
  const canSend = reporter.canSend;
  reporter.canSend = () => !stopped && !!pageOf(win.location.pathname) && canSend();
  const profile = (r: Reporter) =>
    gates.profiles && r.answer === "yes" && permitted() ? r.browserProfileId?.() : undefined;
  // A recorder can serialize document metadata outside element masks. Restrict it
  // to reviewed public addresses and stop before any private route can be sent.
  const mayRecord = (r: Reporter) =>
    gates.recording &&
    r.strictReplay === true &&
    !!profile(r) &&
    r.canRecord?.() === true &&
    !win.location.search &&
    !win.location.hash &&
    route?.path === win.location.pathname;
  function syncReplay() {
    if (!sdk) return;
    if (recordingAs && (!mayRecord(reporter) || recordingAs !== reporter.tabId)) {
      recordingAs = undefined;
      sdk.stopRecording();
    }
    if (!recordingAs && mayRecord(reporter)) {
      const tab = reporter.tabId;
      recordingAs = tab;
      void sdk
        .startRecording(reporter)
        .catch(() => false)
        .then((started) => {
          if (!started && recordingAs === tab) recordingAs = undefined;
        });
    }
  }
  // Core owns the bounded pending queue and clears it on withdrawal.
  async function connect() {
    const { createPostHogClient } = await import("@gumlark/blipit-core/posthog");
    if (stopped) return;
    sdk = createPostHogClient<Reporter>({
      page: () => win.location.origin + (route?.path ?? "/"),
      browserProfileId: profile,
      replay: { maskText, maskAttribute, allowed: (r) => recordingAs === r.tabId && mayRecord(r) },
    });
    sdk.connect(reporter);
    syncReplay();
  }
  const click = (event: MouseEvent) => {
    if (!(event.target instanceof Element) || !event.isTrusted) return;
    const target = event.target.closest("button[data-testid],a[data-testid]");
    if (target) control(target.getAttribute("data-testid") ?? "");
  };
  const fullscreen = () =>
    count(win.document.fullscreenElement ? "broadcast_fullscreen" : "broadcast_windowed");
  const failure = () => count("script_error");
  const rejected = () => count("promise_error");
  let web: typeof webAnalytics | undefined;
  let hasScreen = false;
  async function configureWeb() {
    if (!gates.vercel || web || !permitted()) return;
    webAnalytics.inject({
      framework: "react",
      disableAutoTrack: true,
      beforeSend: (event) => (permitted() ? filter(event) : null),
    });
    web = webAnalytics;
    if (hasScreen) webPage();
  }
  function webPage() {
    if (route && permitted()) web?.pageview({ path: route.path, route: route.path });
  }
  function report(item: Notice) {
    if (item.kind === "page") {
      route = item.route;
      hasScreen = true;
      syncReplay();
      if (win.navigator.onLine) reporter.waitForPage?.(route.path);
      shared("screen_viewed", { screen: route.screen });
      webPage();
      return;
    }
    if (!permitted()) return;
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
    mount: (host, settings) => mountChoice(host, settings, reporter),
  });
  const refresh = () => {
    syncReplay();
    if (!web && permitted()) void configureWeb().catch(() => {});
  };
  const unsubscribe = reporter.subscribe(refresh);
  win.addEventListener("online", refresh);
  win.addEventListener("offline", refresh);
  win.addEventListener("click", click, true);
  win.document.addEventListener("fullscreenchange", fullscreen);
  win.addEventListener("error", failure);
  win.addEventListener("unhandledrejection", rejected);
  const loaded = () => {
    const timing = win.performance.getEntriesByType("navigation")[0];
    if (timing && timing.duration > 0)
      count(
        timing.duration < 1000 ? "load_fast" : timing.duration < 3000 ? "load_medium" : "load_slow",
      );
  };
  if (win.document.readyState === "complete") loaded();
  else win.addEventListener("pageshow", loaded, { once: true });
  void connect().catch(() => {});
  void configureWeb().catch(() => {});
  return () => {
    stopped = true;
    unsubscribe();
    detach();
    sdk?.stopRecording();
    win.removeEventListener("online", refresh);
    win.removeEventListener("offline", refresh);
    win.removeEventListener("click", click, true);
    win.document.removeEventListener("fullscreenchange", fullscreen);
    win.removeEventListener("error", failure);
    win.removeEventListener("unhandledrejection", rejected);
    win.removeEventListener("pageshow", loaded);
  };
}
