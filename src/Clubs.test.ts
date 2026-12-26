import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { makeLeague, type Team } from "@blipit/league";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { Clubs } from "./Clubs";

const [team] = makeLeague();
function view(id: string, teams: Team[] = [team], busy: string[] = []) {
  const save = vi.fn<(team: Team) => Promise<void>>().mockResolvedValue(undefined),
    go = vi.fn<(path: string) => void>(),
    remove = vi.fn<(id: string) => Promise<void>>().mockResolvedValue(undefined);
  const result = renderToStaticMarkup(
    createElement(GameThemeProvider, {
      children: createElement(Clubs, { id, teams, busy, save, go, remove }),
    }),
  );
  expect(save).not.toHaveBeenCalled();
  expect(go).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  return result;
}
function restore(club: Team, step = 0, player?: string) {
  const draft = JSON.stringify({
    club,
    place: { step, player },
    manualCode: true,
    manualCrest: true,
    customLooks: [],
  });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => (key === "blipit-ice:draft:v1:" + club.id ? draft : null),
  });
}
afterEach(() => vi.unstubAllGlobals());

it("offers recovery paths for a missing team and an empty collection", () => {
  const empty = view("", []);
  expect(empty).toContain("Your first club");
  expect(empty).toContain("Create new team");
  expect(empty).toContain("Start a league");
  const missing = view("unavailable");
  expect(missing).toContain("Team not found");
  expect(missing).toContain("Back to team list");
  expect(missing).not.toContain("Save team");
});
it("keeps the saved club when storage is unavailable or a draft is malformed", () => {
  for (const getItem of [
    () => {
      throw Error("Blocked");
    },
    () => "{broken",
    () => JSON.stringify({ club: { id: team.id }, place: { step: 2 } }),
  ]) {
    vi.stubGlobal("sessionStorage", { getItem });
    const result = view(team.id);
    expect(result).toContain('value="' + team.name + '"');
    expect(result).not.toContain("earlier roster");
  }
});
it("restores a matching draft but leaves a new revision undisturbed", () => {
  restore({ ...team, name: "Lanterns" });
  expect(view("")).toContain("Continue draft");
  expect(view(team.id)).toContain('value="Lanterns"');
  const newer = view(team.id, [{ ...team, revision: team.revision + 1 }]);
  expect(newer).not.toContain("Lanterns");
  expect(newer).toContain("earlier roster");
});
it("rejects malformed draft players without discarding editable incomplete teams", () => {
  const damaged = structuredClone(team);
  damaged.players[0].face = 30;
  damaged.name = "Broken";
  restore(damaged);
  expect(view(team.id)).not.toContain('value="Broken"');
  restore({ ...team, name: "Unfinished", players: team.players.slice(0, 4) });
  expect(view(team.id)).toContain('value="Unfinished"');
});
it("gives new teams a guide and saved teams freely accessible parts", () => {
  const guide = view("new");
  expect(guide).toContain('<nav aria-label="Steps">');
  expect(guide).toContain('aria-current="step"');
  expect(guide).toContain(">Next ");
  expect(guide).not.toContain("Dress four C");
  const saved = view(team.id);
  expect(saved).toContain('<nav aria-label="Parts of the team">');
  expect(saved).toContain('aria-current="page"');
  expect(saved).not.toContain(">Next ");
  expect(saved).toContain(">Save team<");
});
it("describes problems in other parts of an incomplete draft and preserves the current part", () => {
  restore({ ...team, name: "", players: team.players.slice(0, 2) }, 1);
  const draft = view(team.id);
  expect(draft).toContain('aria-description="Choose a unique team name."');
  expect(draft).toContain('aria-description="Dress four C');
  expect(draft).toMatch(/aria-current="page"[^>]*>Look</);
  expect(draft).not.toContain("Before you save");
  restore({ ...team, secondary: team.primary }, 0);
  const lowContrast = view(team.id);
  expect(lowContrast).toContain('aria-description="The team colors are hard to tell apart."');
  expect(lowContrast).not.toContain("Before you save");
});
it("offers an explicit preview download when data saving is enabled", () => {
  vi.stubGlobal("navigator", { connection: { saveData: true } });
  const page = view(team.id);
  expect(page).toContain("Load 3D");
  expect(page).toContain("Drawn uniform");
});
it("prevents deleting active clubs and bypasses unsaved roster changes during a season", () => {
  restore({ ...team, name: "Do not apply" }, 2);
  const list = view("", [team], [team.id]);
  expect(list).toMatch(/aria-label="Delete [^"]+" disabled/);
  expect(list).toContain("In season");
  expect(list).toContain("Career stats");
  const active = view(team.id, [team], [team.id]);
  expect(active).toContain("players unlock when the season ends");
  expect(active).toContain("Reset colors");
  expect(active).not.toContain("Add player");
  expect(active).not.toContain("Do not apply");
  expect(active).not.toContain("Parts of the team");
  expect(active).not.toContain('aria-current="step"');
});
it("restores the complete lineup, defensive pairs, two goalies and scratch slots", () => {
  restore(team, 2);
  const board = view(team.id);
  expect(board.match(/data-line-slot=/g)).toHaveLength(team.players.length);
  for (const group of ["Line 1", "Line 4", "Pair 1", "Pair 3", "Goalies", "Scratches"])
    expect(board).toContain(">" + group + "<");
  for (const person of team.players) expect(board).toContain('data-person="' + person.id + '"');
  expect(board).toContain("Special units");
});
it("resumes a specific saved goalie, including their number and protected role", () => {
  const keeper = team.players[18];
  restore(team, 2, keeper.id);
  const player = view(team.id);
  expect(player).toContain('value="' + keeper.name + '"');
  expect(player).toContain('value="' + keeper.number + '"');
  expect(player).toContain("Catches");
  expect(player).toContain("Ratings");
  expect(player).toMatch(/<option value="C" disabled/);
  expect(player).toContain("Remove player");
  expect(player).not.toContain("Parts of the team");
});
