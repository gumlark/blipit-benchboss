import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each([
  ["benchboss.blipit.net", false],
  ["review.vercel.app", false],
  ["next.benchboss.blipit.net", false],
  ["staging.benchboss.blipit.net", true],
  ["staging.benchboss.blipit.net.example", false],
  ["dynasty.blipit.net", false],
  ["staging.dynasty.blipit.net", true],
  ["staging.dynasty.blipit.net.example", false],
] as const)(
  "identifies the beta and preserves the installed app on %s",
  async (hostname, testing) => {
    vi.stubGlobal("location", { hostname });
    const { staging, pageTitle, installLabel } = await import("./installIdentity");
    expect(staging).toBe(testing);
    const manifest = JSON.parse(
      readFileSync(testing ? "public/staging.webmanifest" : "public/manifest.webmanifest", "utf8"),
    );
    const title = "BlipIt Bench Boss Hockey Beta";
    expect(readFileSync("index.html", "utf8")).toContain("<title>" + title + "</title>");
    expect(manifest).toMatchObject({
      id: "/",
      scope: "/",
      start_url: "/",
      name: title + (testing ? " · Staging" : ""),
      short_name: testing ? "Staging Beta · Bench Boss" : "Bench Boss Beta",
    });
    expect(installLabel).toBe(manifest.short_name);
    const prefix = testing ? "Staging · " : "";
    expect(pageTitle(title)).toBe(prefix + title);
    for (const page of ["How to Play", "Backups"]) {
      const label = pageTitle(page + " · BlipIt Bench Boss Hockey");
      expect(label).toBe(prefix + page + " · " + title);
      expect(pageTitle(label)).toBe(label);
    }
  },
);
