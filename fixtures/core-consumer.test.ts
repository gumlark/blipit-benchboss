import { readFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { GameThemeProvider } from "@blipit/sports-core/ui";
import { renderToStaticMarkup as render } from "react-dom/server";
const renderToStaticMarkup = (children: React.ReactNode) =>
  render(createElement(GameThemeProvider, { children }));
import { preProcessFile, sys } from "typescript";
import { expect, it } from "vitest";
import { AppHeader, CareerCard, type CardColumn, type CardRow } from "@blipit/sports-core/ui";

const root = fileURLToPath(new URL("../packages/sports-core/", import.meta.url));
it("keeps production imports inside sports-core or its declared React, Three and BlipIt dependencies", () => {
  const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));
  const files = sys.readDirectory(resolve(root, "src"), [".ts", ".tsx"], ["**/*.test.*"]);
  expect(files.length).toBeGreaterThan(0);
  const outside: string[] = [];
  for (const path of files) {
    const source = readFileSync(path, "utf8");
    for (const { fileName: name } of preProcessFile(source, true, true).importedFiles) {
      if (name.startsWith(".")) {
        const dep = resolve(dirname(path), name);
        if (dep.startsWith(resolve(root, "src") + sep)) continue;
      } else if (
        ["react", "three", "@gumlark/blipit-components", "@gumlark/blipit-voices"].some(
          (dep) =>
            Object.hasOwn(pkg.dependencies, dep) && (name === dep || name.startsWith(dep + "/")),
        )
      )
        continue;
      outside.push(path + " imports " + name);
    }
  }
  expect(outside).toEqual([]);
});

it("respects host-defined nested routes even when an Ice URL has a different meaning", () => {
  const icon = () => null;
  const html = renderToStaticMarkup(
    createElement(AppHeader, {
      brand: "Track",
      items: [
        ["/game", "Events", icon],
        ["/game/league", "Heats", icon],
        ["/leagues", "Divisions", icon],
      ],
      path: "/game/league/sprinter",
      go: () => {},
    }),
  );
  expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  expect(html).toMatch(/<a[^>]+aria-label="Heats"[^>]*aria-current="page"/);
});

it("renders a baseball card from preformatted season rows in a second consumer", () => {
  const columns: CardColumn[] = [
    { short: "AB", name: "At bats" },
    { short: "AVG", name: "Batting average", extra: true },
  ];
  const rows: CardRow[] = [
    { key: "2025", group: "Valley", label: "2025", values: [0, "—"] },
    { key: "2026", group: "Valley", label: "2026", note: "Two clubs", values: [90, ".300"] },
    { key: "career", label: "Career", total: true, values: [90, ".300"] },
  ];
  const card = (selected: string) =>
    renderToStaticMarkup(
      createElement(CareerCard, {
        number: 0,
        club: "Riverside",
        name: "Alba Cruz",
        basics: "SS · Bats both ways",
        badge: createElement("span", null, "AC"),
        color: "#1d252b",
        columns,
        rows,
        selected,
        select: () => {},
        fact: "First hit in May.",
      }),
    );
  const html = card("2026");
  expect(html.match(/>Valley</g)).toHaveLength(1);
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
  expect(html).toContain('aria-label="Batting average"');
  expect(html).toContain("Two clubs");
  expect(html).toContain("SS · Bats both ways");
  expect(html).toContain("First hit in May.");
  expect(html).toContain("<dd>.300</dd>");
  expect(card("2025")).toContain("<dd>—</dd>");
});
