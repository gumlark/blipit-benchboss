/**
 * Adapted from gumlark/blipit-legends scripts/release.ts (GPL-3.0-only).
 * Run with Node 24 before installing dependencies.
 *
 * yarn release [1.2.0]                collect the waiting notes and raise the version
 * yarn release:check                  check committed branch changes against origin/main
 * node scripts/release.ts notes 1.2.0 print a release's bullets
 * node scripts/release.ts decide [before] choose whether to publish
 */
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const LEVELS = ["none", "patch", "minor", "major"] as const;
type Level = (typeof LEVELS)[number];

export interface Note {
  file: string;
  level: Level;
  /** For players, without the bullet. */
  lines: string[];
}

const FOLDER = ".changes";
const CHANGELOG = "CHANGELOG.md";
const VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
const isVersion = (value: unknown): value is string =>
  typeof value === "string" &&
  VERSION.test(value) &&
  value.split(".").every((part) => Number.isSafeInteger(Number(part)));
const checkedVersion = (value: unknown): string => {
  if (!isVersion(value)) throw new Error("Use a version like 1.2.0.");
  return value;
};

const noteFile = (path: string) =>
  /^\.changes\/[^/]+\.md$/.test(path) && path !== ".changes/README.md";
const releaseBranch = (branch: string) => /^release\/.+/.test(branch);

/** Reads a note, or throws what is wrong with it. */
export const readNote = (file: string, text: string): Note => {
  const [, head, body] =
    /^---\r?\nlevel:[ \t]*(\S+)[ \t]*\r?\n---(?:\r?\n|$)([^]*)$/.exec(text) ?? [];
  const level = LEVELS.find((name) => name === head);
  if (!level)
    throw new Error(
      `${file}: start it with "level: patch" between --- and choose from ${LEVELS.join(", ")}`,
    );
  const written = body.split(/\r?\n/).filter((line) => line.trim() !== "");
  const wrong = written.find((line) => !/^- \S.*[.!?]$/.test(line));
  if (wrong) throw new Error(`${file}: write each line as "- A sentence."`);
  if (level !== "none" && written.length === 0)
    throw new Error(`${file}: a ${level} change needs a line for players`);
  if (level === "none" && written.length > 0)
    throw new Error(`${file}: "none" means players notice nothing, so it takes no lines`);
  return { file, level, lines: written.map((line) => line.slice(2)) };
};

export const compareVersions = (a: string, b: string): number => {
  const [left, right] = [a, b].map((version) => checkedVersion(version).split(".").map(Number));
  const differs = left.findIndex((part, i) => part !== right[i]);
  return differs < 0 ? 0 : left[differs] - right[differs];
};

export const nextVersion = (version: string, notes: Note[]): string => {
  const [major, minor, patch] = checkedVersion(version).split(".").map(Number);
  const has = (level: Level) => notes.some((note) => note.level === level);
  if (has("major")) return `${major + 1}.0.0`;
  if (has("minor")) return `${major}.${minor + 1}.0`;
  if (has("patch")) return `${major}.${minor}.${patch + 1}`;
  throw new Error("No waiting note asks for a release");
};

/** The changelog with the new release on top. The biggest changes come first. */
export const addRelease = (changelog: string, version: string, notes: Note[]): string => {
  const lines = [...notes]
    .sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level))
    .flatMap((note) => note.lines.map((line) => `- ${line}`));
  const section = `## ${version}\n\n${lines.join("\n")}\n`;
  const newest = changelog.search(/^## /m);
  return newest < 0
    ? `${changelog.trimEnd()}\n\n${section}`
    : `${changelog.slice(0, newest)}${section}\n${changelog.slice(newest)}`;
};

/** The lines of one release, or nothing when the changelog doesn't have it. */
export const releaseLines = (changelog: string, version: string): string => {
  const sections = changelog.split(/^## /m).slice(1);
  const section = sections.find((text) => text.split(/\r?\n/, 1)[0].trim() === version);
  return section?.split(/\r?\n/).slice(1).join("\n").trim() ?? "";
};

/** Every release in the changelog, newest first, with its lines without their bullets. */
export const releasesIn = (changelog: string): { version: string; notes: string[] }[] =>
  [...changelog.matchAll(/^## (\S+)\s*$/gm)].map(([, version]) => ({
    version,
    notes: releaseLines(changelog, version)
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.replace(/^- /, "")),
  }));

/** The changelog without one release, for a release that is made again. */
export const withoutRelease = (changelog: string, version: string): string =>
  changelog
    .split(/^(?=## )/m)
    .filter((section) => section.split(/\r?\n/, 1)[0].trim() !== `## ${version}`)
    .join("");

/** Whether a file is part of what players get, and not only of its documents or tests. */
export const reachesPlayers = (file: string): boolean => {
  if (/\.(test|spec|manual)\.[jt]sx?$|\/README\.md$|^src\/(test|__tests__)\//.test(file))
    return false;
  if (/^packages\/[^/]+\/(docs|test|tests)\//.test(file)) return false;
  return (
    /^(src|public|packages|help-site|scripts\/brand)\//.test(file) ||
    [
      "index.html",
      "package.json",
      "yarn.lock",
      "vite.config.ts",
      "vercel.json",
      "scripts/arena-files.mjs",
      "scripts/build-voices.mjs",
      "scripts/slice_voices.py",
      "scripts/render-voices.py",
    ].includes(file)
  );
};

export interface Change {
  files: string[];
  addedNotes: string[];
  branch: string;
  versionBefore: string;
  version: string;
  changelog: string;
}

const askingForRelease = (notes: Note[]): string[] =>
  notes.filter(({ level }) => level !== "none").map(({ file }) => file);

/**
 * What is wrong with a branch, in words that say how to put it right. `own` are the notes that
 * wait on the branch, `waiting` those that wait once it is merged.
 */
export const problemsWith = (change: Change, own: Note[], waiting = own): string[] => {
  const { files, addedNotes, branch, versionBefore, version, changelog } = change;
  if (releaseBranch(branch)) {
    const problems = [];
    if (compareVersions(version, versionBefore) <= 0)
      problems.push(`${version} is not newer than ${versionBefore}`);
    if (!releaseLines(changelog, version))
      problems.push(`${CHANGELOG} has no lines for ${version}. Run yarn release.`);
    const late = askingForRelease(own);
    if (late.length > 0)
      problems.push(`These notes aren't in the release, so run yarn release again: ${late.join()}`);
    // A fix that was released from its own branch can have left its note on main.
    const told = waiting.filter(
      ({ file, lines }) =>
        !late.includes(file) &&
        lines.some((line) => changelog.split(/\r?\n/).includes(`- ${line}`)),
    );
    if (told.length > 0)
      problems.push(
        `${CHANGELOG} has these already, so delete them: ${told.map((n) => n.file).join()}`,
      );
    return problems;
  }
  if (version !== versionBefore)
    return ["Only a release changes the version in package.json. Take your edit out."];
  if (addedNotes.some(noteFile) || !files.some(reachesPlayers)) return [];
  const name = `${FOLDER}/${branch.replace(/[^a-zA-Z0-9_.-]+/g, "-") || "change"}.md`;
  return [`This changes what players get, so add ${name}. ${FOLDER}/README.md shows how.`];
};

export interface Moment {
  /** False when somebody runs the workflow by hand, on a release/ branch. */
  isPush: boolean;
  version: string;
  versionBefore?: string;
  /** Every version with a tag. */
  released: string[];
  /** Where the tag of this version is, if it has one. */
  taggedAt?: "this commit" | "before the push" | "another commit";
  changelog: string;
  waiting: Note[];
}

const newestOf = (versions: string[]): string | undefined =>
  [...versions].sort(compareVersions).at(-1);

/** Whether a commit goes live, with the reason when it doesn't. Throws when it should but can't. */
export const decide = (moment: Moment): { isRelease: boolean; reason: string } => {
  const { isPush, version, versionBefore, released, taggedAt, changelog, waiting } = moment;
  const stays = (reason: string) => ({ isRelease: false, reason });
  const goes = { isRelease: true, reason: `${version} goes live.` };
  checkedVersion(version);
  // A main push must contain an increase, even on the first run and even
  // when someone has already tagged this commit. A workflow retry sees
  // the same original before SHA and therefore the same increase.
  if (isPush) {
    if (!versionBefore || version === versionBefore) return stays("No version increase.");
    if (compareVersions(version, versionBefore) < 0)
      throw new Error(`The version moved backwards from ${versionBefore} to ${version}.`);
  }
  const newest = newestOf(released);
  if (taggedAt === "this commit") {
    if (version !== newest)
      throw new Error(`${newest} is out since. To go back to ${version}, use its tag.`);
  } else if (taggedAt) {
    if (!isPush) throw new Error(`${version} is out already. Run yarn release on this branch.`);
    if (taggedAt === "before the push")
      throw new Error(`${version} was released before, and a number is never used again.`);
    return stays(`${version} is live already. Its branch has now been merged.`);
  } else if (released.includes(version)) {
    throw new Error(`Cannot verify the tag for ${version}.`);
  }

  if (!releaseLines(changelog, version))
    throw new Error(`${CHANGELOG} has no lines for ${version}. Run yarn release.`);
  if (newest && compareVersions(version, newest) < 0)
    throw new Error(`${newest} is out, so ${version} can't be released. Take a later number.`);
  if (isPush && newest && !releaseLines(changelog, newest))
    throw new Error(`${newest} is out, but ${CHANGELOG} here lacks it. Merge its branch first.`);
  const late = askingForRelease(waiting);
  if (late.length > 0)
    throw new Error(
      `These notes aren't in ${version} yet. Run yarn release again for ${late.join(", ")}, ` +
        "or use a release/ branch for a single fix.",
    );
  return goes;
};

const git = (...args: string[]): string =>
  execFileSync("git", args, { encoding: "utf8", shell: false }).trimEnd();
const versionIn = (json: string): string => checkedVersion(JSON.parse(json).version);

const waitingNotes = (): Note[] =>
  (existsSync(FOLDER) ? readdirSync(FOLDER, { withFileTypes: true }) : [])
    .filter((entry) => noteFile(`${FOLDER}/${entry.name}`))
    .map((entry) => {
      if (!entry.isFile()) throw new Error("Each change note must be a regular file.");
      return entry.name;
    })
    .sort()
    .map((file) => readNote(`${FOLDER}/${file}`, readFileSync(`${FOLDER}/${file}`, "utf8")));

const releasedVersions = (): string[] =>
  git("tag", "--list", "v*")
    .split("\n")
    .map((tag) => tag.slice(1))
    .filter(isVersion);

function mainVersion(): string | undefined {
  if (!git("branch", "--remotes", "--list", "origin/main")) return;
  let base: string;
  try {
    base = git("merge-base", "origin/main", "HEAD");
  } catch (error) {
    // A shallow checkout can have both refs without a common ancestor.
    if ((error as { status?: number }).status === 1) return;
    throw error;
  }
  if (!git("ls-tree", "--name-only", base, "--", "package.json")) return;
  return versionIn(git("show", `${base}:package.json`));
}

// Without history, undo the lowest nonzero increment. This keeps a draft
// patch in place for a second patch but lets a minor or major raise it.
function inferredBase(draft: string): string {
  const parts = checkedVersion(draft).split(".").map(Number);
  const last = parts.findLastIndex((part) => part > 0);
  if (last >= 0) parts[last]--;
  return parts.join(".");
}

/** Repeating the cut before tagging folds new bullets into the untagged draft. */
export function planRelease(
  before: string,
  changelog: string,
  released: string[],
  notes: Note[],
  named?: string,
  initialBase?: string,
) {
  const newest = newestOf(released);
  const lines = released.includes(before) ? "" : releaseLines(changelog, before);
  let asked: string;
  if (lines) {
    const base = newest ?? initialBase ?? inferredBase(before);
    asked = newestOf([before, nextVersion(base, notes)])!;
    changelog = withoutRelease(changelog, before);
    const made = lines
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => line.replace(/^- /, ""));
    notes = [{ file: "", level: "major", lines: made }, ...notes];
  } else asked = nextVersion(newestOf([before, ...released])!, notes);
  if (named !== undefined && (!isVersion(named) || compareVersions(named, asked) < 0))
    throw new Error(`${named} has to be a version like ${asked}, or a later one`);
  const version = checkedVersion(named ?? asked);
  return { version, changelog: addRelease(changelog, version, notes) };
}

const release = (named?: string): void => {
  git("fetch", "--quiet", "--tags", "origin");
  const notes = waitingNotes();
  const json = readFileSync("package.json", "utf8");
  const before = versionIn(json);
  const previous = readFileSync(CHANGELOG, "utf8");
  const released = releasedVersions();
  const initialBase =
    !released.length && releaseLines(previous, before) ? mainVersion() : undefined;
  const { version, changelog } = planRelease(before, previous, released, notes, named, initialBase);
  const changed = json.replace(
    /("version"\s*:\s*")[^"]+(")/,
    (_, lead, end) => lead + version + end,
  );
  if (versionIn(changed) !== version) throw new Error("Cannot update package.json safely.");
  writeFileSync("package.json", changed);
  writeFileSync(CHANGELOG, changelog);
  for (const { file } of notes) rmSync(file);
  console.log(`${before} is now ${version}. Read the new lines in ${CHANGELOG}, then commit.`);
};

// The PR branch name is display data only. Git receives argv, never shell source.
const check = (
  base = "origin/main",
  branch = process.env.GITHUB_HEAD_REF || git("branch", "--show-current"),
): void => {
  if (!/^(?:origin\/main|main|HEAD\^1|[0-9a-f]{7,64})$/.test(base))
    throw new Error("Check against origin/main, HEAD^1 or a base commit.");
  const from = git("merge-base", base, "HEAD");
  const diff = (...args: string[]) =>
    git("diff", "-z", "--name-only", "--no-renames", ...args, from, "HEAD", "--")
      .split("\0")
      .filter(Boolean);
  const change: Change = {
    files: diff(),
    addedNotes: diff("--diff-filter=A").filter(noteFile),
    branch,
    versionBefore: versionIn(git("show", `${from}:package.json`)),
    version: versionIn(readFileSync("package.json", "utf8")),
    changelog: readFileSync(CHANGELOG, "utf8"),
  };
  const waiting = waitingNotes();
  // With GitHub's synthetic merge the second parent is the actual PR branch.
  // A hotfix from a live tag can leave unrelated notes on main.
  const tip = base === "HEAD^1" && git("rev-list", "--parents", "-1", "HEAD").split(" ")[2];
  const onBranch = tip && git("ls-tree", "-rz", "--name-only", tip, "--", `${FOLDER}/`).split("\0");
  const own = onBranch ? waiting.filter(({ file }) => onBranch.includes(file)) : waiting;
  const problems = problemsWith(change, own, waiting);
  if (problems.length > 0) throw new Error(problems.join("\n"));
  console.log("Nothing is missing for the next release.");
};

const decideHere = (before?: string): void => {
  const version = versionIn(readFileSync("package.json", "utf8"));
  if (before !== undefined && !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(before))
    throw new Error("Pass the full commit ID from before the push.");
  if (before === undefined) {
    const branch = process.env.GITHUB_REF_NAME || git("branch", "--show-current");
    if (
      process.env.GITHUB_EVENT_NAME === "push" ||
      !releaseBranch(branch) ||
      process.env.GITHUB_REF_TYPE === "tag"
    )
      throw new Error("Run a manual release on a release/ branch.");
  }
  const previous =
    before && !/^0+$/.test(before) && git("ls-tree", "--name-only", before, "--", "package.json")
      ? versionIn(git("show", `${before}:package.json`))
      : undefined;
  const released = releasedVersions();
  const whereTagged = (): Moment["taggedAt"] => {
    const tagged = git("rev-parse", `refs/tags/v${version}^{commit}`);
    if (tagged === git("rev-parse", "HEAD")) return "this commit";
    if (before && previous && git("merge-base", tagged, before) === tagged)
      return "before the push";
    return "another commit";
  };
  const { isRelease, reason } = decide({
    isPush: before !== undefined,
    version,
    versionBefore: previous,
    released,
    taggedAt: released.includes(version) ? whereTagged() : undefined,
    changelog: readFileSync(CHANGELOG, "utf8"),
    waiting: waitingNotes(),
  });
  console.error(reason);
  console.log(`version=${version}\nrelease=${isRelease}`);
};

export const runRelease = ([command, ...args]: string[]): void => {
  if (command === "cut" && args.length <= 1) release(...args);
  else if (command === "check" && args.length <= 2) check(...args);
  else if (command === "notes" && args.length === 1) {
    const lines = releaseLines(readFileSync(CHANGELOG, "utf8"), checkedVersion(args[0]));
    if (!lines) throw new Error(`${CHANGELOG} has no lines for ${args[0]}.`);
    console.log(lines);
  } else if (command === "decide" && args.length <= 1) decideHere(...args);
  else
    throw new Error(
      "Use cut [version], check [base] [branch], notes <version> or decide [before].",
    );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runRelease(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
