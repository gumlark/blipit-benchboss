import { spawnSync } from "node:child_process";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sourceFor, syncPreview, publish } from "./deploy.mjs";

const source = "a".repeat(40);
const prior = "b".repeat(40);
const created = "c".repeat(40);
const repo = { full_name: "gumlark/blipit-benchboss" };
const pull = {
  state: "open",
  base: { ref: "main", repo },
  head: { ref: "fix/goal", repo, sha: source },
  labels: [{ name: "preview" }],
};
const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url)));
const wait = async () => {};
const blob = (value) => ({
  encoding: "base64",
  content: Buffer.from(JSON.stringify(value)).toString("base64"),
});

function fake({
  pr = pull,
  current = null,
  status = "success",
  next = pr,
  owner = true,
  settings = config,
} = {}) {
  const writes = [];
  let reads = 0;
  let notes = [
    { id: 1, user: null, body: "Previous contributor" },
    { id: 5, user: { login: "person" }, body: "<!-- preview-link -->" },
    { id: 6, user: { login: "github-actions[bot]" }, body: "Unrelated note" },
  ];
  const api = async (path, method = "GET", data) => {
    if (method !== "GET") {
      writes.push({ path, method, data });
      if (path === "git/trees") return { sha: "updated" };
      if (path === "git/commits") return { sha: created };
      if (path === "issues/12/comments")
        notes.push({ ...data, id: 7, user: { login: "github-actions[bot]" } });
      return {};
    }
    if (path === "pulls/12") return reads++ ? next : pr;
    if (path === "git/ref/heads/preview/pr-12" || path === "git/ref/heads/production")
      return current && { object: { sha: current } };
    if (path === "git/commits/" + prior)
      return { message: owner ? "Ice preview #12 of " + source : "User branch" };
    if (path === "git/commits/" + source)
      return { tree: { sha: "original" }, author: { name: "source", email: "author@example.com" } };
    if (path === "contents/vercel.json?ref=" + source) return blob(settings);
    if (path === "contents/package.json?ref=" + source) return blob({ version: "0.1.2" });
    if (path === "commits/" + created + "/status")
      return { statuses: [{ context: "Vercel", state: status }] };
    if (path.startsWith("issues/12/comments?")) return notes;
    throw Error("Unexpected API call " + path);
  };
  return { api, writes, notes };
}

test("only main builds directly from source for permanent staging", () => {
  assert.deepEqual(config.git.deploymentEnabled, { "**": false, main: true });
});
test("only open, labeled, same-repository PRs into main qualify", () => {
  assert.equal(sourceFor(pull), source);
  for (const diff of [
    { state: "closed" },
    { labels: [] },
    { labels: [{ name: "preview-please" }] },
    { base: { repo, ref: "production" } },
    { head: { ...pull.head, repo: null } },
    { head: { ...pull.head, repo: { full_name: "fork/blipit-ice" } } },
    { head: { ...pull.head, ref: "preview/pr-8" } },
    { head: { ...pull.head, ref: "production" } },
  ])
    assert.equal(sourceFor({ ...pull, ...diff }), null);
});
test("unlabeled, stale and scheduled events cannot start builds", async () => {
  for (const pr of [
    { ...pull, labels: [] },
    { ...pull, state: "closed" },
  ]) {
    const a = fake({ pr });
    await syncPreview(a.api, "12", wait);
    assert.deepEqual(a.writes, []);
  }
  const b = fake({ next: { ...pull, labels: [] } });
  await syncPreview(b.api, "12", wait);
  assert.ok(!b.writes.some((w) => w.path.startsWith("git/refs")));
  const c = fake();
  await syncPreview(c.api, "12", wait, true);
  assert.deepEqual(c.writes, []);
});
test("a preview snapshots only the PR head, strips workflow files and posts a single verified link", async () => {
  const { api, writes } = fake();
  await syncPreview(api, "12", wait);
  const tree = writes.find((w) => w.path === "git/trees").data;
  assert.equal(tree.base_tree, "original");
  assert.equal(tree.tree.find((f) => f.path === ".github").sha, null);
  const file = (path) => JSON.parse(tree.tree.find((f) => f.path === path).content);
  assert.deepEqual(file("vercel.json"), {
    ...config,
    git: { deploymentEnabled: { "**": false, "preview/pr-12": true } },
  });
  assert.deepEqual(file("public/version.json"), { version: "0.1.2", sha: source });
  assert.deepEqual(writes.find((w) => w.path === "git/refs").data, {
    sha: created,
    ref: "refs/heads/preview/pr-12",
  });
  assert.equal(writes.filter((w) => w.path === "issues/12/comments").length, 1);
  assert.match(
    writes.find((w) => w.path === "issues/comments/7").data.body,
    /blipit-ice-git-preview-pr-12-maniator\.vercel\.app/,
  );
  assert.deepEqual(
    writes.filter((w) => w.path.startsWith("statuses/")).map((w) => w.data.state),
    ["pending", "success"],
  );
});
test("later pushes append without forcing or touching production", async () => {
  const { api, writes } = fake({ current: prior });
  await syncPreview(api, "12", wait);
  assert.deepEqual(writes.find((w) => w.path === "git/commits").data.parents, [prior]);
  assert.deepEqual(writes.find((w) => w.path === "git/refs/heads/preview/pr-12").data, {
    sha: created,
    force: false,
  });
  assert.ok(!writes.some((w) => w.path.includes("production")));
});
test("cleanup deletes only the owned branch and marked bot comment", async () => {
  for (const pr of [
    { ...pull, labels: [] },
    { ...pull, state: "closed" },
  ]) {
    const { api, writes, notes } = fake({ current: prior, pr });
    notes.push({
      id: 9,
      user: { login: "github-actions[bot]" },
      body: "<!-- preview-link -->\nLink",
    });
    await syncPreview(api, "12", wait);
    assert.deepEqual(
      writes.map((w) => [w.method, w.path]),
      [
        ["DELETE", "issues/comments/9"],
        ["DELETE", "git/refs/heads/preview/pr-12"],
      ],
    );
  }
});
test("malformed inputs and unrelated branches fail closed", async () => {
  const a = fake({ current: prior, owner: false });
  await assert.rejects(syncPreview(a.api, "../production", wait), /Invalid PR/);
  await assert.rejects(syncPreview(a.api, "12", wait), /unrelated/);
  await assert.rejects(publish(a.api, "HEAD"), /Invalid/);
  await assert.rejects(publish(fake().api, source), /Seed the production branch/);
  assert.deepEqual(a.writes, []);
  const b = fake({ settings: { git: { deploymentEnabled: true } } });
  await assert.rejects(syncPreview(b.api, "12", wait), /Only main/);
  assert.deepEqual(b.writes, []);
});
test("a timeout or failed Vercel build never gets a green preview status", async () => {
  for (const status of ["pending", "failure", "error"]) {
    const { api, writes } = fake({ status });
    await assert.rejects(syncPreview(api, "12", wait), /failed|timed out/);
    assert.ok(!writes.some((w) => w.data?.state === "success"));
  }
});
test("release and rollback append to production and verify the full public source SHA", async () => {
  const { api, writes } = fake({ current: prior });
  let attempts = 0;
  await publish(
    api,
    source,
    async (url) => {
      assert.match(url, /^https:\/\/blipit-ice\.vercel\.app\/version\.json\?/);
      return {
        ok: true,
        json: async () => ({
          sha: ++attempts === 1 ? prior : source,
          version: attempts === 2 ? "0.0.1" : "0.1.2",
        }),
      };
    },
    wait,
  );
  assert.equal(attempts, 3);
  assert.deepEqual(writes.find((w) => w.path === "git/commits").data.parents, [prior]);
  assert.deepEqual(writes.at(-1), {
    path: "git/refs/heads/production",
    method: "PATCH",
    data: { sha: created, force: false },
  });
  assert.deepEqual(
    JSON.parse(writes[0].data.tree.find((f) => f.path === "vercel.json").content).git
      .deploymentEnabled,
    { "**": false, production: true },
  );
});
test("old production content cannot pass the live check", async () => {
  const { api } = fake({ current: prior });
  await assert.rejects(
    publish(api, source, async () => ({ ok: true, json: async () => ({ sha: prior }) }), wait),
    /did not confirm/,
  );
});

test("CLI rejects other repositories before routing any operation", () => {
  for (const name of [repo.full_name, "fork/blipit-benchboss", "gumlark/blipit-ice", ""]) {
    const result = spawnSync(process.execPath, [".github/scripts/deploy.mjs", "invalid"], {
      env: { GITHUB_REPOSITORY: name, GH_TOKEN: "mock" },
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      name === repo.full_name ? /Error: Unknown operation/ : /Error: Ice workflow only/,
    );
  }
});

test("only exact staging hosts receive the noindex rule", () => {
  const rules = config.headers.filter((rule) =>
    rule.headers.some(({ key, value }) => key === "X-Robots-Tag" && value === "noindex"),
  );
  assert.deepEqual(
    rules.map((rule) => [rule.source, rule.has]),
    ["staging.dynasty.blipit.net", "staging.benchboss.blipit.net"].map((value) => [
      "/(.*)",
      [{ type: "host", value }],
    ]),
  );
});

test("workflow guards match the repository accepted by deployment tooling", () => {
  for (const name of ["preview", "release", "release-pr"]) {
    const file = new URL("../workflows/" + name + ".yml", import.meta.url);
    assert.ok(readFileSync(file, "utf8").includes("github.repository == '" + repo.full_name + "'"));
  }
});
