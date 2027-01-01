import { summarize } from "./browser-timing.mjs";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function selection(suite, profile) {
  if (!["desktop", "phone"].includes(profile) || !["accessibility", "gameplay"].includes(suite))
    throw new Error("Unknown browser lane");
  return [
    "e2e",
    "--project=" + profile,
    suite === "accessibility" ? "--grep" : "--grep-invert",
    "@accessibility",
    ...(suite === "accessibility" ? ["--workers=2"] : []),
    "--reporter=line,json,./.github/scripts/browser-timing.mjs",
  ];
}

const specs = (suite) => [...suite.specs, ...(suite.suites ?? []).flatMap(specs)];

// Collect without grep so a broken filter cannot also shrink the expected set.
// Playwright's JSON reporter removes the leading @ from inherited tags.
export function verifyInventory(inventory, report, suite, profile) {
  if (inventory.errors.length) throw new Error("Browser discovery failed");
  const expected = new Map();
  for (const spec of inventory.suites.flatMap(specs)) {
    const accessible = spec.tags.includes("accessibility") || spec.title.includes("@accessibility");
    if (accessible !== (suite === "accessibility")) continue;
    if (
      !spec.id ||
      expected.has(spec.id) ||
      spec.tests.length !== 1 ||
      spec.tests[0].projectName !== profile
    )
      throw new Error("Invalid inventory: " + spec.title);
    expected.set(spec.id, spec.title);
  }
  if (!expected.size) throw new Error("Empty browser inventory");
  for (const spec of report.suites.flatMap(specs)) {
    if (spec.tests.length !== 1 || !expected.delete(spec.id))
      throw new Error("Unexpected or duplicate test: " + spec.title);
  }
  if (expected.size) throw new Error("Missing tests: " + [...expected.values()].join(", "));
}

export function verify(report, profile) {
  const tests = report.suites.flatMap(specs).flatMap((spec) => spec.tests);
  if (!tests.length || report.errors.length) throw new Error("Missing or broken browser run");
  for (const test of tests) {
    if (
      test.projectName !== profile ||
      test.status !== "expected" ||
      test.expectedStatus !== "passed" ||
      test.results.at(-1)?.status !== "passed"
    )
      throw new Error("Unexpected browser outcome: " + JSON.stringify(test.annotations));
  }
  return tests.length;
}

// Print diagnostics even for failed attempts. Missing or corrupt JSON must never
// mask the original nonzero status or make a successful process pass unverified.
export function finishRun(status, read, reportTiming) {
  try {
    const report = read();
    reportTiming?.(report);
    return report;
  } finally {
    if (status !== 0) process.exitCode = status ?? 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [suite, profile] = process.argv.slice(2);
  const args = selection(suite, profile);
  function run(options, output, reportTiming) {
    rmSync(output, { force: true });
    const result = spawnSync(process.execPath, [".yarn/releases/yarn-4.19.0.cjs", ...options], {
      env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: output },
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    const report = finishRun(
      result.status,
      () => JSON.parse(readFileSync(output, "utf8")),
      reportTiming,
    );
    if (result.status !== 0) process.exit(result.status ?? 1);
    return report;
  }
  const inventory = run(
    ["e2e", "--project=" + profile, "--list", "--reporter=json"],
    "playwright-report/inventory.json",
  );
  const report = run(args, "playwright-report/results.json", (data) =>
    summarize(data, suite, profile),
  );
  verifyInventory(inventory, report, suite, profile);
  const count = verify(report, profile);
  console.log(count, suite, "checks passed on", profile);
}
