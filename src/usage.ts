import { actionFor, routeFor, summary } from "./usagePolicy";

type View = "3D" | "Classic" | "Radio";
const fixed = [
  "save_created",
  "save_deleted",
  "save_failed",
  "editor_saved",
  "editor_created",
  "view_classic",
  "view_broadcast",
  "view_radio",
  "sound_tv",
  "sound_radio",
  "sound_off",
  "captions_on",
  "captions_off",
  "game_resumed",
  "broadcast_opened",
  "broadcast_failed",
  "broadcast_module_fast",
  "broadcast_module_slow",
  "broadcast_quality_changed",
  "broadcast_replay",
  "broadcast_fullscreen",
  "broadcast_windowed",
  "broadcast_menu",
  "broadcast_settings",
  "storage_failed",
  "script_error",
  "promise_error",
  "load_fast",
  "load_medium",
  "load_slow",
] as const;
type Fixed = (typeof fixed)[number];

export type Notice =
  | { kind: "page"; route: NonNullable<ReturnType<typeof routeFor>> }
  | { kind: "control"; control: NonNullable<ReturnType<typeof actionFor>> }
  | { kind: "action"; code: Fixed }
  | { kind: "game_started" | "game_finished"; details: ReturnType<typeof summary> }
  | { kind: "league_started" | "league_finished"; teams: number; games: number };

export interface Usage {
  report(notice: Notice): void;
  mount(host: HTMLElement, settings: boolean): () => void;
}

// No provider by default. The approved host must be installed before React mounts.
let active: Usage | undefined;
export function installUsage(adapter: Usage) {
  active = adapter;
  return () => {
    if (active === adapter) active = undefined;
  };
}
function emit(notice: Notice) {
  try {
    active?.report(notice);
  } catch {
    /* Reporting must never affect a save or a game. */
  }
}
export function screen(path: string) {
  const route = routeFor(path);
  if (route) emit({ kind: "page", route });
}
export function control(id: string) {
  const action = actionFor(id);
  if (action) emit({ kind: "control", control: action });
}
export function count(code: Fixed) {
  if (fixed.includes(code)) emit({ kind: "action", code });
}
export function gameUsage(
  kind: "game_started" | "game_finished",
  managed: number,
  view: View,
  league: boolean,
) {
  emit({ kind, details: summary(managed, view, league) });
}
export function leagueUsage(
  kind: "league_started" | "league_finished",
  season: { teams: readonly unknown[]; games: readonly unknown[] },
) {
  const teams = season.teams.length;
  const games = season.games.length;
  if (
    Number.isInteger(teams) &&
    teams >= 2 &&
    teams <= 256 &&
    Number.isInteger(games) &&
    games >= 1 &&
    games <= 1000
  )
    emit({ kind, teams, games });
}
export function mountChoice(host: HTMLElement, settings: boolean) {
  try {
    return active?.mount(host, settings);
  } catch {
    return;
  }
}
export function hasUsage() {
  return !!active;
}
