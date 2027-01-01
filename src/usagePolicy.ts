type Route = {
  screen:
    | "home"
    | "leagues"
    | "teams"
    | "help"
    | "editor"
    | "exhibition"
    | "stats"
    | "credits"
    | "contact"
    | "game"
    | "saves";
  path: string;
};
const routes: readonly [RegExp, Route["screen"], string][] = [
  [/^\/$/, "home", "/"],
  [/^\/teams$/, "teams", "/teams"],
  [/^\/teams\/new$/, "editor", "/teams/new"],
  [/^\/teams\/[^/]+\/edit$/, "editor", "/teams/:team/edit"],
  [/^\/leagues$/, "leagues", "/leagues"],
  [/^\/leagues\/new$/, "leagues", "/leagues/new"],
  [/^\/leagues\/[^/]+(?:\/.*)?$/, "leagues", "/leagues/:league"],
  [/^\/exhibition\/new$/, "exhibition", "/exhibition/new"],
  [/^\/game$/, "game", "/game"],
  [/^\/game\/league\/[^/]+$/, "game", "/game/league/:game"],
  [/^\/saves$/, "saves", "/saves"],
  [/^\/(?:stats|career-stats)(?:\/.*)?$/, "stats", "/stats"],
  [/^\/help(?:\/.*)?$/, "help", "/help"],
  [/^\/contact$/, "contact", "/contact"],
  [/^\/credits$/, "credits", "/credits"],
];
export function routeFor(input: string): Route | undefined {
  if (/[?#\s]/.test(input)) return;
  const found = routes.find(([pattern]) => pattern.test(input));
  if (found) return { screen: found[1], path: found[2] };
}

export function eligible(input: {
  host: string;
  protocol: string;
  online: boolean;
  automated: boolean;
  agent: string;
  dnt: string | null;
  gpc: boolean;
  excluded: boolean;
  build: boolean;
}) {
  if (
    !input.build ||
    input.protocol !== "https:" ||
    !input.online ||
    input.automated ||
    input.excluded ||
    input.gpc ||
    input.dnt === "1" ||
    input.dnt === "yes" ||
    !input.agent ||
    /bot|crawl|spider|preview|headless|lighthouse|playwright|puppeteer|selenium|chatgpt|claude|openai|perplexity|codex|anthropic|googleother|curl|wget/i.test(
      input.agent,
    )
  )
    return;
  if (input.host === "benchboss.blipit.net") return "production";
}

const controls = new Map([
  ["home-leagues-button", "leagues"],
  ["home-new-game-button", "exhibition"],
  ["home-teams-button", "teams"],
  ["home-saves-button", "saves"],
  ["home-stats-button", "stats"],
  ["home-help-button", "help"],
  ["header-home", "home"],
  ["header-more", "menu"],
  ["header-settings", "settings"],
  ["home-report-link", "report"],
  ["home-version", "updates"],
  ["home-studio-link", "gumlark"],
  ["home-continue-season-button", "continue_league"],
  ["home-resume-exhibition", "resume_exhibition"],
  ["home-resume-league-game", "resume_league"],
] as const);
const controlNames = Array.from(controls.keys());
export function actionFor(id: string) {
  return controls.get(id as (typeof controlNames)[number]);
}
export function summary(managed: number, view: "Classic" | "Radio" | "3D", league: boolean) {
  return {
    manager: managed < 0 ? "off" : "on",
    view: view === "3D" ? "broadcast" : view === "Radio" ? "radio" : "classic",
    competition: league ? "league" : "exhibition",
  } as const;
}
