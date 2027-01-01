// Derived from gumlark/blipit-legends .github/workflows/{preview,release}.yml
// at 40d6f30, GPL-3.0-only. Never check out or execute PR code in this job.
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

// Forks can import the helpers for tests. The CLI requires an exact match below.
const allowed = ["gumlark/blipit-dynasty", "gumlark/blipit-benchboss"];
export const repo = allowed.includes(process.env.GITHUB_REPOSITORY)
  ? process.env.GITHUB_REPOSITORY
  : allowed[0];
const marker = "<!-- preview-link -->";
const origin = "https://blipit-ice.vercel.app";
const shaPattern = /^[a-f0-9]{40}$/;

async function github(path, method = "GET", data) {
  const response = await fetch("https://api.github.com/repos/" + repo + "/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + process.env.GH_TOKEN,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 404 && method === "GET" && path.startsWith("git/ref/")) return null;
  if (!response.ok) throw new Error(method + " " + path + " HTTP " + response.status);
  return response.status === 204 ? null : response.json();
}

async function pages(api, path) {
  const all = [];
  for (let page = 1; ; page++) {
    const items = await api(path + "?per_page=100&page=" + page);
    all.push(...items);
    if (items.length < 100) return all;
  }
}

function summary(line) {
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n");
}

export function sourceFor(pr) {
  if (
    pr.base.repo.full_name !== repo ||
    pr.base.ref !== "main" ||
    pr.head.repo?.full_name !== repo ||
    pr.state !== "open" ||
    pr.head.ref.startsWith("preview/") ||
    pr.head.ref === "production" ||
    !pr.labels.some((label) => label.name === "preview")
  )
    return null;
  if (!shaPattern.test(pr.head.sha)) throw new Error("Invalid source SHA");
  return pr.head.sha;
}

const previewTitle = (n) => "Ice preview #" + n + " of ";
function previewRef(n) {
  if (!/^[1-9]\d*$/.test(String(n))) throw new Error("Invalid PR number");
  return "preview/pr-" + n;
}

async function snapshot(api, branch, source, parent, title, stillCurrent) {
  if (!shaPattern.test(source)) throw new Error("Invalid deployment SHA");
  const file = async (path) => {
    const blob = await api("contents/" + path + "?ref=" + source);
    if (blob.encoding !== "base64") throw new Error("Expected " + path + " to be a file");
    return JSON.parse(Buffer.from(blob.content, "base64").toString("utf8"));
  };
  const [head, config, pkg] = await Promise.all([
    api("git/commits/" + source),
    file("vercel.json"),
    file("package.json"),
  ]);
  const allowed = config.git?.deploymentEnabled;
  if (
    allowed !== false &&
    !(allowed?.["**"] === false && allowed.main === true && Object.keys(allowed).length === 2)
  )
    throw new Error("Only main may build directly from source");
  if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) throw new Error("Invalid app version");
  // Only this generated branch can deploy its copy. A normal branch named
  // preview/pr-N still contains the default deny rule.
  config.git.deploymentEnabled = { "**": false, [branch]: true };
  const json = (path, value) => ({
    path,
    mode: "100644",
    type: "blob",
    content: JSON.stringify(value) + "\n",
  });
  const tree = await api("git/trees", "POST", {
    base_tree: head.tree.sha,
    tree: [
      { path: ".github", mode: "040000", type: "tree", sha: null },
      json("vercel.json", config),
      json("public/version.json", { version: pkg.version, sha: source }),
    ],
  });
  const commit = await api("git/commits", "POST", {
    tree: tree.sha,
    parents: parent ? [parent] : [],
    message: title + source,
    author: { name: head.author.name, email: head.author.email },
  });
  if (!(await stillCurrent())) return null;
  if (parent) await api("git/refs/heads/" + branch, "PATCH", { sha: commit.sha, force: false });
  else await api("git/refs", "POST", { ref: "refs/heads/" + branch, sha: commit.sha });
  return { sha: commit.sha, version: pkg.version };
}

async function comment(api, number, text) {
  const path = "issues/" + number + "/comments";
  const matches = (await pages(api, path)).filter(
    (c) => c.user?.login === "github-actions[bot]" && c.body?.startsWith(marker),
  );
  if (text) {
    const body =
      marker + "\n" + text + "\n\nEach push refreshes this link while the `preview` label is on.";
    const first = matches.shift();
    if (first) await api("issues/comments/" + first.id, "PATCH", { body });
    else await api(path, "POST", { body });
  }
  for (const old of matches) await api("issues/comments/" + old.id, "DELETE");
}

export async function syncPreview(api, number, wait = sleep, cleanOnly = false) {
  const branch = previewRef(number);
  const readSource = async () => sourceFor(await api("pulls/" + number));
  const source = await readSource();
  if (cleanOnly && source) return;
  const current = await api("git/ref/heads/" + branch);
  const parent = current?.object.sha;
  const title = previewTitle(number);
  if (parent && !(await api("git/commits/" + parent)).message.startsWith(title)) {
    throw new Error("Refusing to change an unrelated branch " + branch);
  }
  if (!source) {
    if (await readSource()) return;
    await comment(api, number, null);
    if (parent) {
      const ref = await api("git/ref/heads/" + branch);
      if (ref?.object.sha !== parent || (await readSource())) return;
      await api("git/refs/heads/" + branch, "DELETE");
    }
    summary("Removed preview for #" + number);
    return;
  }
  const unchanged = async () => (await readSource()) === source;
  const commit = await snapshot(api, branch, source, parent, title, unchanged);
  if (!commit) return;
  const url = "https://blipit-ice-git-preview-pr-" + number + "-maniator.vercel.app";
  const status = (state, description) =>
    api("statuses/" + source, "POST", {
      context: "Preview",
      target_url: url,
      state,
      description,
    });
  await status("pending", "Waiting for Vercel");
  await comment(api, number, "Building a preview of " + source + ".");
  for (let attempt = 0; attempt < 30; attempt++) {
    await wait(10000);
    const response = await api("commits/" + commit.sha + "/status");
    const build = response.statuses.find((s) => s.context === "Vercel");
    if (!["success", "failure", "error"].includes(build?.state)) continue;
    if (!(await unchanged())) return;
    const ok = build.state === "success";
    const text = ok
      ? "**[Open the preview](" + url + ")** of " + source + "."
      : "Vercel could not build the preview of " + source + ". Check the deployment log.";
    await status(build.state, ok ? "Preview ready" : "Vercel build failed");
    await comment(api, number, text);
    summary(text);
    if (!ok) throw new Error("Vercel build failed");
    return;
  }
  if (!(await unchanged())) return;
  await status("error", "Preview could not be verified");
  await comment(
    api,
    number,
    "Timed out waiting for Vercel to confirm " + source + ". Retry the preview workflow.",
  );
  throw new Error("Preview timed out");
}

export async function publish(api, source, check = fetch, wait = sleep) {
  if (!shaPattern.test(source)) throw new Error("Invalid deployment SHA");
  const readLive = async () => {
    const tip = (await api("git/ref/heads/production"))?.object?.sha;
    if (!shaPattern.test(tip))
      throw new Error("Seed the production branch from the verified live source first");
    return tip;
  };
  const live = await readLive();
  const deployed = await snapshot(api, "production", source, live, "Live: ", async () => {
    if ((await readLive()) !== live)
      throw new Error("Production advanced while preparing the release");
    return true;
  });
  for (let i = 0; i < 60; i++) {
    await wait(15000);
    try {
      const r = await check(origin + "/version.json?at=" + Date.now(), {
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) continue;
      const stamp = await r.json();
      if (stamp.sha === source && stamp.version === deployed.version) {
        summary(stamp.version + " (" + source + ") is live on " + origin);
        return;
      }
    } catch {
      /* Allow transient failures while Vercel switches the alias. */
    }
  }
  throw new Error("Production did not confirm " + source + ". Inspect Vercel before retrying.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.GITHUB_REPOSITORY !== repo || !process.env.GH_TOKEN)
    throw new Error("Ice workflow only");
  const [action, value] = process.argv.slice(2);
  if (action === "production") await publish(github, value);
  else if (action === "preview") await syncPreview(github, value);
  else if (action === "cleanup") {
    const failures = [];
    for (const { ref } of await pages(github, "git/matching-refs/heads/preview/pr-")) {
      const n = /^refs\/heads\/preview\/pr-([1-9]\d*)$/.exec(ref)?.[1];
      if (!n) continue;
      try {
        await syncPreview(github, n, sleep, true);
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Failed to clean up one or more previews");
  } else throw new Error("Unknown operation");
}
