import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const ci = read(".github/workflows/ci.yml");
const install = read(".github/actions/yarn-install/action.yml");
const manifest = JSON.parse(read("package.json"));

test("CI uses the pinned runtime, archive cache and immutable checkout", () => {
  const yarn = ".yarn/releases/yarn-" + manifest.packageManager.split("@")[1] + ".cjs";
  assert.ok(read(".yarnrc.yml").includes("yarnPath: " + yarn));
  assert.equal(read(".nvmrc").trim() + ".x", manifest.engines.node);
  assert.match(install, /node-version-file: \.nvmrc/);
  assert.ok(install.includes("node " + yarn + " install --immutable"));
  assert.match(install, /path: \.yarn\/cache\n/);
  assert.equal(ci.split("uses: ./.github/actions/yarn-install").length, 3);
  for (const [, file] of ci.matchAll(/node (\.yarn\/\S+)/g)) assert.equal(file, yarn);
  const pw = manifest.devDependencies["@playwright/test"];
  assert.equal(manifest.devDependencies["playwright-core"], pw);
  assert.ok(ci.includes("mcr.microsoft.com/playwright:v" + pw + "-noble"));
});

test("all protected lanes stay wired to ready PRs and main", () => {
  assert.match(ci, /^  check:$/m);
  assert.ok(ci.includes("name: ${{ matrix.suite }} on ${{ matrix.profile }}"));
  assert.ok(ci.includes("suite: [accessibility, gameplay]"));
  assert.ok(ci.includes("profile: [desktop, phone]"));
  assert.match(ci, /ready_for_review, converted_to_draft/);
  assert.doesNotMatch(ci, /paths(-ignore)?:|continue-on-error:|pull_request_target/);
  assert.match(ci, /run: node \.github\/scripts\/browser\.mjs/);
});
