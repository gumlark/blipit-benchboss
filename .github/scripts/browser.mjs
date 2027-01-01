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
    "--reporter=line,json",
  ];
}

export function verify(report, profile) {
  const specs = (suite) => [...suite.specs, ...(suite.suites ?? []).flatMap(specs)];
  const tests = report.suites.flatMap(specs).flatMap((spec) => spec.tests);
  if (!tests.length || report.errors.length) throw new Error("Missing or broken browser run");
  for (const test of tests) {
    if (test.projectName !== profile || test.status !== "expected" ||
        test.expectedStatus !== "passed" || test.results.at(-1)?.status !== "passed")
      throw new Error("Unexpected browser outcome: " + JSON.stringify(test.annotations));
  }
  return tests.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [suite, profile] = process.argv.slice(2);
  const args = selection(suite, profile);
  const output = "playwright-report/results.json";
  rmSync(output, { force: true });
  const result = spawnSync(process.execPath, [".yarn/releases/yarn-4.19.0.cjs", ...args], {
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: output },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
  const count = verify(JSON.parse(readFileSync(output, "utf8")), profile);
  console.log(count, suite, "checks passed on", profile);
}
