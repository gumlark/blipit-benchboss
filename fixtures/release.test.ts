// Adapted from gumlark/blipit-legends src/__tests__/release.test.ts (GPL-3.0-only).
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  addRelease,
  type Change,
  compareVersions,
  decide,
  type Moment,
  nextVersion,
  type Note,
  planRelease,
  problemsWith,
  releasesIn,
  reachesPlayers,
  readNote,
  releaseLines,
  runRelease,
  withoutRelease,
} from "../scripts/release";

// Exercise the CLI using an in-memory checkout. No network, tags, release files
// or Git metadata in the real project are touched by these tests.
const sandbox = vi.hoisted(() => ({
  files: new Map<string, string>(),
  git: vi.fn<(program: string, args: string[], options: { shell: boolean }) => string>(),
}));
vi.mock("node:child_process", () => ({ execFileSync: sandbox.git }));
vi.mock("node:fs", () => ({
  readFileSync: (file: string) => {
    const source = sandbox.files.get(file);
    if (source === undefined) throw new Error("Unexpected read of " + file);
    return source;
  },
  existsSync: (path: string) => path === ".changes",
  readdirSync: () =>
    [...sandbox.files.keys()]
      .filter((path) => path.startsWith(".changes/"))
      .map((path) => ({ name: path.slice(9), isFile: () => true })),
  writeFileSync: (file: string, source: string) => sandbox.files.set(file, source),
  rmSync: (file: string) => sandbox.files.delete(file),
}));

describe("Node release commands", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    sandbox.files.clear();
    sandbox.git.mockReset();
  });

  it("runs a named cut, reads the bullets and decides on an increased main push", () => {
    const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const original = '{"version":"0.1.0","private":true}';
    sandbox.files.set("package.json", original);
    sandbox.files.set("CHANGELOG.md", "# What's new\n");
    sandbox.files.set(".changes/README.md", "Note guide");
    sandbox.files.set(".changes/fix.md", "---\nlevel: patch\n---\n- A clearer view.\n");
    sandbox.files.set(".changes/internal.md", "---\nlevel: none\n---\n");
    sandbox.git.mockImplementation((command, args, options) => {
      expect([command, options.shell]).toEqual(["git", false]);
      const output: Record<string, string> = {
        fetch: "",
        tag: "",
        "ls-tree": "package.json",
        show: original,
      };
      if (!(args[0] in output)) throw new Error("Unexpected command.");
      return output[args[0]];
    });
    runRelease(["cut", "1.0.0"]);
    expect([...sandbox.files.keys()]).toEqual([
      "package.json",
      "CHANGELOG.md",
      ".changes/README.md",
    ]);
    expect(sandbox.files.get("package.json")).toBe('{"version":"1.0.0","private":true}');
    runRelease(["notes", "1.0.0"]);
    expect(stdout).toHaveBeenLastCalledWith("- A clearer view.");
    runRelease(["decide", "f".repeat(40)]);
    expect(stdout).toHaveBeenLastCalledWith("version=1.0.0\nrelease=true");
    runRelease(["decide", "0".repeat(40)]);
    expect(stdout).toHaveBeenLastCalledWith("version=1.0.0\nrelease=false");
    vi.stubEnv("GITHUB_EVENT_NAME", "workflow_dispatch");
    vi.stubEnv("GITHUB_REF_TYPE", "branch");
    vi.stubEnv("GITHUB_REF_NAME", "main");
    expect(() => runRelease(["decide"])).toThrow(/release\/ branch/);
    vi.stubEnv("GITHUB_REF_NAME", "release/urgent");
    runRelease(["decide"]);
    expect(stdout).toHaveBeenLastCalledWith("version=1.0.0\nrelease=true");
  });

  it("checks a synthetic merge without treating the PR branch as a command or a revision", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const branch = "release/fix-$(data)";
    sandbox.files.set("package.json", '{"version":"1.1.1"}');
    sandbox.files.set("CHANGELOG.md", "## 1.1.1\n\n- Better lighting.\n");
    sandbox.files.set(".changes/waiting.md", "---\nlevel: minor\n---\n- A new arena.\n");
    let onBranch = "";
    sandbox.git.mockImplementation((command, args, options) => {
      expect(command).toBe("git");
      expect(options.shell).toBe(false);
      expect(args.join(" ")).not.toContain(branch);
      switch (args[0]) {
        case "merge-base":
          expect(args[1]).toBe("HEAD^1");
          return "base";
        case "diff":
          return args.includes("--diff-filter=A") ? "" : "package.json\0CHANGELOG.md\0";
        case "show":
          return '{"version":"1.1.0"}';
        case "rev-list":
          return "merge base head";
        case "ls-tree":
          expect(args).toContain("head");
          return onBranch;
        default:
          throw new Error("Unexpected command.");
      }
    });
    runRelease(["check", "HEAD^1", branch]);
    onBranch = ".changes/waiting.md\0";
    expect(() => runRelease(["check", "HEAD^1", branch])).toThrow(/waiting.md/);
    expect(() => runRelease(["check", "--help", branch])).toThrow(/Check against/);
    expect(() => runRelease(["decide", "--help"])).toThrow(/commit ID/);
  });

  it.each([
    ["0.1.1", "minor", "0.2.0"],
    ["0.1.1", "major", "1.0.0"],
    ["0.2.0", "major", "1.0.0"],
    ["1.2.0", "major", "1.2.0"],
  ])("recuts the first draft %s for a %s change against main", (draft, level, expected) => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    sandbox.files.set("package.json", JSON.stringify({ version: draft }));
    sandbox.files.set("CHANGELOG.md", `# What's new\n\n## ${draft}\n\n- First fix.\n`);
    sandbox.files.set(".changes/late.md", `---\nlevel: ${level}\n---\n- Later change.\n`);
    const calls = new Map([
      ["fetch --quiet --tags origin", ""],
      ["tag --list v*", ""],
      ["branch --remotes --list origin/main", "origin/main"],
      ["merge-base origin/main HEAD", "base"],
      ["ls-tree --name-only base -- package.json", "package.json"],
      ["show base:package.json", '{"version":"0.1.0"}'],
    ]);
    sandbox.git.mockImplementation((_, args) => {
      const result = calls.get(args.join(" "));
      if (result === undefined) throw new Error("Unexpected command.");
      return result;
    });
    runRelease(["cut"]);
    expect(sandbox.files.get("package.json")).toBe(JSON.stringify({ version: expected }));
    expect(releasesIn(sandbox.files.get("CHANGELOG.md")!)).toEqual([
      { version: expected, notes: ["First fix.", "Later change."] },
    ]);
    expect(sandbox.files.has(".changes/late.md")).toBe(false);
  });
});

const note = (level: Note["level"], ...lines: string[]): Note => ({
  file: `.changes/${level}.md`,
  level,
  lines,
});

describe("a change note", () => {
  it("has a level and lines for players", () => {
    expect(readNote("a.md", "---\nlevel: minor\n---\n\n- New skates.\n- New gloves!\n")).toEqual({
      file: "a.md",
      level: "minor",
      lines: ["New skates.", "New gloves!"],
    });
    expect(readNote("a.md", "---\r\nlevel: none\r\n---\r\n").lines).toEqual([]);
  });

  it.each([
    ["no level", "- New skates.\n", /start it with "level/],
    ["an unknown level", "---\nlevel: huge\n---\n- New skates.\n", /start it with "level/],
    ["no lines", "---\nlevel: patch\n---\n", /needs a line/],
    ["a line without a bullet", "---\nlevel: patch\n---\nNew skates.\n", /write each line/],
    ["a line without a period", "---\nlevel: patch\n---\n- New skates\n", /write each line/],
    ["lines nobody notices", "---\nlevel: none\n---\n- New skates.\n", /takes no lines/],
  ])("is refused with %s", (_what, text, problem) => {
    expect(() => readNote("a.md", text)).toThrow(problem);
  });
});

it("raises the version once, by the biggest change", () => {
  expect(nextVersion("1.2.3", [note("patch"), note("none")])).toBe("1.2.4");
  expect(nextVersion("1.2.3", [note("patch"), note("minor"), note("minor")])).toBe("1.3.0");
  expect(nextVersion("1.2.3", [note("minor"), note("major")])).toBe("2.0.0");
  expect(() => nextVersion("1.2.3", [note("none")])).toThrow(/asks for a release/);
});

it("puts 1.10.0 after 1.9.0", () => {
  expect(["1.10.0", "2.0.0", "1.9.0"].sort(compareVersions)).toEqual(["1.9.0", "1.10.0", "2.0.0"]);
  expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
});

it("keeps every release's lines, the newest first", () => {
  const first = addRelease("# What's new\n\nIntro.\n", "1.1.0", [
    note("patch", "A fix."),
    note("minor", "New skates."),
  ]);
  const second = addRelease(first, "1.1.1", [note("patch", "Another fix.")]);
  expect(second).toBe(
    "# What's new\n\nIntro.\n\n## 1.1.1\n\n- Another fix.\n\n## 1.1.0\n\n- New skates.\n- A fix.\n",
  );
  expect(releaseLines(second, "1.1.0")).toBe("- New skates.\n- A fix.");
  expect(releaseLines(second, "1.1")).toBe("");
  expect(withoutRelease(second, "1.1.1")).toBe(first);
});

it("tells what players get from documents and tests", () => {
  const reach = ["src/index.tsx", "packages/engine/src/play.ts", "public/visits.js", "vercel.json"];
  reach.push("scripts/build-voices.mjs");
  const dont = [
    "docs/analytics.md",
    "src/sw.test.ts",
    "src/test/setup.ts",
    "packages/engine/README.md",
    "packages/engine/docs/play.md",
    ".github/workflows/ci.yml",
    "e2e/tests/home.spec.ts",
  ];
  expect(reach.filter(reachesPlayers)).toEqual(reach);
  expect(dont.filter(reachesPlayers)).toEqual([]);
});

describe("the check of a branch", () => {
  const change: Change = {
    files: ["src/index.tsx"],
    addedNotes: [".changes/fix-skates.md"],
    branch: "fix/skates",
    versionBefore: "1.1.0",
    version: "1.1.0",
    changelog: "## 1.2.0\n\n- Skates.\n",
  };

  it("asks for a note only when players get something else", () => {
    expect(problemsWith(change, [])).toEqual([]);
    expect(problemsWith({ ...change, addedNotes: [] }, [])).toEqual([
      expect.stringContaining("add .changes/fix-skates.md"),
    ]);
    expect(problemsWith({ ...change, addedNotes: [], files: ["docs/a.md"] }, [])).toEqual([]);
  });

  it("requires an added markdown note, not the notes guide or a nested file", () => {
    for (const added of [".changes/README.md", ".changes/sub/abc.md", ".changes/wip.txt"]) {
      expect(problemsWith({ ...change, addedNotes: [added] }, [])).toHaveLength(1);
    }
  });

  it("lets only a release change the version", () => {
    expect(problemsWith({ ...change, version: "1.2.0" }, [])).toHaveLength(1);
    const release = { ...change, branch: "release/1.2.0", version: "1.2.0", addedNotes: [] };
    expect(problemsWith(release, [note("none")])).toEqual([]);
    expect(problemsWith(release, [note("patch", "Late.")])).toEqual([
      expect.stringContaining(".changes/patch.md"),
    ]);
    expect(problemsWith({ ...release, version: "1.1.0" }, [])).not.toEqual([]);
    expect(problemsWith({ ...release, changelog: "" }, [])).toEqual([
      expect.stringContaining("no lines for 1.2.0"),
    ]);
  });

  it("lets a single fix leave main's notes waiting, but not its own", () => {
    const fix = { ...change, branch: "release/1.2.0", version: "1.2.0", addedNotes: [] };
    expect(problemsWith(fix, [], [note("minor", "Not ready.")])).toEqual([]);
    expect(problemsWith(fix, [], [note("patch", "Skates.")])).toEqual([
      expect.stringContaining("delete them: .changes/patch.md"),
    ]);
  });
});

describe("what goes live", () => {
  const merge: Moment = {
    isPush: true,
    version: "1.1.0",
    versionBefore: "1.1.0",
    released: ["1.0.1", "1.1.0"],
    taggedAt: "before the push",
    changelog: "## 1.1.0\n\n- Skates.\n\n## 1.0.1\n\n- The start.\n",
    waiting: [note("minor", "Not ready.")],
  };
  const release: Moment = {
    ...merge,
    version: "1.2.0",
    released: ["1.0.1", "1.1.0"],
    taggedAt: undefined,
    changelog: `## 1.2.0\n\n- Gloves.\n\n${merge.changelog}`,
    waiting: [note("none")],
  };
  const byHand: Moment = { ...release, isPush: false, versionBefore: undefined };

  it("is a new version, from main or its own branch", () => {
    expect(decide(merge).isRelease).toBe(false);
    expect(decide(release).isRelease).toBe(true);
    expect(decide(byHand).isRelease).toBe(true);
  });

  it("is the same release when its run is repeated, unless a newer one is out", () => {
    const again: Moment = { ...release, taggedAt: "this commit", released: ["1.1.0", "1.2.0"] };
    expect(decide(again).isRelease).toBe(true);
    expect(() => decide({ ...again, released: ["1.2.0", "1.10.0"] })).toThrow("1.10.0 is out");
  });

  it("is nothing when the branch of a released fix is merged", () => {
    const merged: Moment = { ...release, taggedAt: "another commit" };
    expect(decide({ ...merged, released: ["1.1.0", "1.2.0"] }).isRelease).toBe(false);
  });

  it("skips every unchanged push, including adoption, a follow-up merge and an existing tag", () => {
    const initial = {
      ...release,
      versionBefore: "0.1.0",
      version: "0.1.0",
      released: [],
      changelog: "# What's new\n",
    };
    for (const m of [
      initial,
      { ...initial, changelog: "## 0.1.0\n\n- A line.\n" },
      { ...release, versionBefore: release.version },
      {
        ...release,
        versionBefore: release.version,
        released: ["1.2.0"],
        taggedAt: "this commit" as const,
      },
      { ...release, versionBefore: undefined },
    ])
      expect(decide(m).isRelease).toBe(false);
  });
  it("requires an increase for the first real release and refuses a downgrade", () => {
    expect(decide({ ...release, released: [] }).isRelease).toBe(true);
    expect(() => decide({ ...release, versionBefore: "1.3.0" })).toThrow(/backwards/);
    expect(() => decide({ ...release, version: "1.2.0\nrelease=true" })).toThrow(/version/);
  });
  it("retains pending note protection when retrying an increased release", () => {
    const retry: Moment = { ...release, taggedAt: "this commit", released: ["1.1.0", "1.2.0"] };
    expect(() => decide({ ...retry, waiting: merge.waiting })).toThrow(/aren't in/);
    expect(() => decide({ ...retry, changelog: merge.changelog })).toThrow(/no lines/);
  });

  it.each<[string, Moment, string]>([
    ["work without its note in it", { ...release, waiting: merge.waiting }, "aren't in 1.2.0"],
    ["no lines for players", { ...release, changelog: merge.changelog }, "no lines for 1.2.0"],
    ["a number that was used", { ...release, taggedAt: "before the push" }, "never used again"],
    ["a branch without a new number", { ...byHand, taggedAt: "another commit" }, "out already"],
    ["a number that is too low", { ...byHand, released: ["1.3.0"] }, "Take a later number"],
    ["a released fix left out", { ...release, released: ["1.1.0", "1.1.1"] }, "lacks it"],
  ])("is never %s", (_what, moment, problem) => {
    expect(() => decide(moment)).toThrow(problem);
  });
});
describe("collecting a release", () => {
  const initial = "# What's new\n";
  const first = [note("minor", "Choose a seat."), note("none")];
  it("keeps the draft floor and honors higher levels without main history", () => {
    const draft = planRelease("0.1.0", initial, [], [note("patch", "A fix.")]);
    const next = (level: Note["level"], named?: string) =>
      planRelease(draft.version, draft.changelog, [], [note(level, "New gear.")], named);
    expect(next("patch").version).toBe("0.1.1");
    expect(next("minor").version).toBe("0.2.0");
    expect(next("major").version).toBe("1.0.0");
    expect(() => next("major", "0.2.0")).toThrow(/1\.0\.0/);
  });
  it("accepts a named milestone and preserves exactly one draft section on another cut", () => {
    expect(planRelease("0.1.0", initial, [], first).version).toBe("0.2.0");
    const made = planRelease("0.1.0", initial, [], first, "1.0.0");
    const again = planRelease(made.version, made.changelog, [], [note("patch", "Fixed the horn.")]);
    expect(releasesIn(again.changelog)).toEqual([
      { version: "1.0.0", notes: ["Choose a seat.", "Fixed the horn."] },
    ]);
    expect(first).toHaveLength(2);
  });
  it("raises a draft again for a larger change above the latest published version", () => {
    const old = addRelease(initial, "1.9.0", [note("minor", "New skates.")]);
    const draft = planRelease("1.9.0", old, ["1.9.0"], [note("patch", "A fix.")]);
    const raised = planRelease(draft.version, draft.changelog, ["1.9.0"], first);
    expect(raised.version).toBe("1.10.0");
    expect(releaseLines(raised.changelog, "1.9.1")).toBe("");
    expect(releaseLines(raised.changelog, "1.9.0")).toBe("- New skates.");
    expect(releaseLines(raised.changelog, "1.10.0")).toBe("- A fix.\n- Choose a seat.");
    const milestone = planRelease(
      raised.version,
      raised.changelog,
      ["1.9.0"],
      [note("major", "New save format.")],
      undefined,
      "0.1.0",
    );
    expect(milestone.version).toBe("2.0.0");
    expect(releasesIn(milestone.changelog).map(({ version }) => version)).toEqual([
      "2.0.0",
      "1.9.0",
    ]);
  });
  it("numbers a hotfix above every published tag after restoring an old release", () => {
    expect(
      planRelease("1.2.0", initial, ["1.2.0", "1.10.0"], [note("patch", "A fix.")]).version,
    ).toBe("1.10.1");
  });
  it.each([
    "0.1.1",
    "0.2",
    "0.2.0-rc1",
    "0.02.0",
    "--help",
    "0.2.0\nrelease=true",
    "9007199254740992.2.3",
  ])("rejects an insufficient or unsafe milestone %s", (requested) => {
    expect(() => planRelease("0.1.0", initial, [], first, requested)).toThrow(/later one/);
  });
  it("cannot manufacture a named milestone from internal notes alone", () => {
    expect(() => planRelease("0.1.0", initial, [], [note("none")], "1.0.0")).toThrow(
      /asks for a release/,
    );
  });
});
