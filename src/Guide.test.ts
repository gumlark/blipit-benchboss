import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { GameThemeProvider } from "@gumlark/blipit-components/game";
import { Guide } from "./Guide";
import { dynastyTheme } from "./siteChrome";
function screen(path: string) {
  const go = vi.fn();
  const result = renderToStaticMarkup(
    createElement(GameThemeProvider, {
      overrides: dynastyTheme,
      children: createElement(Guide, { path, go }),
    }),
  );
  expect(go).not.toHaveBeenCalled();
  return result;
}
it("offers the searchable directory on unknown and empty help links", () => {
  const index = screen("/help");
  expect(index).toContain('type="search"');
  expect(index).toContain('aria-label="Search help"');
  expect(index).toContain("Fix a problem");
  expect(index).toContain("Your first game");
  expect(index).toContain("Bench Boss Hockey is in beta.");
  const status = screen("/help/whats-new");
  expect(status).toContain("Classic, 3D and Radio all use the same simulation.");
  expect(status).toContain("Report a bug or idea");
  expect(screen("/help/old-bookmark")).toBe(index);
});
it("labels the directions on the rink and defines the rule abbreviations in context", () => {
  const rink = screen("/help/hockey-basics/");
  expect(rink).toContain('role="img"');
  expect(rink).toContain("Overhead rink");
  for (const zone of ["Defending", "Neutral", "Attacking"]) expect(rink).toContain(zone);
  const glossary = screen("/help/glossary");
  expect(glossary).toContain("Tag up");
  expect(glossary).toContain("Power play");
  expect(screen("/help/rules")).toContain("Simulation limits");
});
it.each([
  ["game-screen", "Keyboard shortcuts", "Press K"],
  ["3d-broadcast", "Take a seat", "Replay"],
  ["decision-tuning", "Protect a lead", "Chase a tie"],
  ["teams", "Manage the units", "Spend ratings carefully"],
  ["manager-mode", "Power play and penalty kill", "Shootout"],
  ["leagues", "Sixteen teams", "Break a tie"],
  ["stats", "Standings", "Goalies"],
  ["saves", "Recover safely", "Keep three exhibitions"],
  ["troubleshooting", "The booth is silent", "Install or use offline"],
  ["whats-new", "Replay studio intro", "Every shift has a story"],
])("provides actionable %s instructions with a return control", (slug, first, second) => {
  const html = screen("/help/" + slug);
  expect(html).toContain(first);
  expect(html).toContain(second);
  expect(html).toContain("All topics");
});
it("keeps license attribution and bug reporting accessible from standalone URLs", () => {
  const credits = screen("/credits");
  expect(credits).toContain('href="/people/LICENSE-rocketbox.txt"');
  expect(credits).toContain('href="/people/fans/LICENSE.txt"');
  expect(credits).toContain('href="https://github.com/gumlark/blipit-core"');
  expect(credits).toContain('href="https://github.com/gumlark/blipit-legends"');
  expect(credits).toContain("By gumlark and contributors.");
  expect(screen("/contact")).toContain(
    "mailto:hello@gumlark.com?subject=BlipIt%20Bench%20Boss%20Hockey",
  );
  expect(screen("/contact")).toContain('href="https://github.com/gumlark/blipit-benchboss"');
});
