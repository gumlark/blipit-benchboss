import { test } from "node:test";
import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { select } from "../../scripts/test-lane.mjs";
import { checkSpec, checkUnit, limit, slowFiles } from "../../scripts/test-policy.mjs";

test("unit and integration selectors partition TypeScript and TSX", () => {
  const files = [
    "one.test.ts",
    "two.integration.test.tsx",
    "three.integration.test.ts",
    "four.test.tsx",
  ];
  assert.deepEqual(select(files, "unit"), [files[3], files[0]]);
  assert.deepEqual(select(files, "integration"), [files[2], files[1]]);
  assert.throws(() => select(files, "all"));
  assert.throws(() => select([], "unit"));
});

test("slow files are attributed to the right lane", () => {
  const rows = slowFiles(
    ["unit.test.ts", "real.integration.test.ts"].map((filepath, index) => ({
      filepath,
      result: { duration: [45_001, 60_000][index] },
    })),
  );
  assert.deepEqual(
    rows.filter(({ file, ms }) => ms > limit(file)).map(({ file }) => file),
    ["unit.test.ts"],
  );
  assert.equal(limit(rows[0].file), 60_000);
});

test("keep large browser journeys split and real 3D out of unit imports", () => {
  assert.throws(() => checkSpec("long.spec.ts", "test\n".repeat(900)), /splitting/);
  const specs = globSync("e2e/**/*.spec.{ts,tsx}");
  assert.ok(specs.length);
  for (const file of specs) checkSpec(file, readFileSync(file, "utf8"));
  for (const file of globSync([
    "src/**/*.test.{ts,tsx}",
    "packages/*/src/**/*.test.{ts,tsx}",
    "fixtures/**/*.test.{ts,tsx}",
  ])) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /new\s+(?:THREE\.)?WebGLRenderer\s*\(/, file);
    checkUnit(file, source);
  }
});

test("every lane checks unit floors and only drafts omit combined coverage", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8").replaceAll("\r\n", "\n");
  const draft = workflow.split("- name: Isolated unit coverage")[1].split("- name: Full unit")[0];
  assert.doesNotMatch(draft, /if:/);
  assert.ok(draft.includes("--coverage.reportsDirectory=coverage-unit"));
  assert.match(draft, /HOCKEY_UNIT_COVERAGE: "1"/);
  assert.match(draft, /--exclude '\*\*\/\*\.integration\.test\.\*'/);
  assert.equal(workflow.split("HOCKEY_UNIT_COVERAGE").length, 2);
  assert.match(
    workflow,
    /if: \$\{\{ !github.event.pull_request.draft \}\}\n +timeout-minutes: 25\n +run: node .* test:coverage\n/,
  );
});

test("import simulations and setup count toward the same file budget", () => {
  const [row] = slowFiles([
    {
      filepath: "backup.integration.test.ts",
      collectDuration: 60_000,
      setupDuration: 1_000,
      result: { duration: 1 },
    },
  ]);
  assert.equal(row.ms, 61_001);
  assert.ok(row.ms > limit(row.file));
});

test("units reject game loops, aliased simulation, real 3D and database setup", () => {
  for (const code of [
    'import { simulate as play } from "@blipit/engine";',
    "engine.simulate(game)",
    'while (g.phase !== "final") step(g);',
    'import "fake-indexeddb/auto"',
    'await import("three/examples/loaders")',
    'require("@dimforge/rapier3d-compat")',
  ]) {
    assert.throws(() => checkUnit("coach.test.ts", code));
    checkUnit("coach.integration.test.ts", code);
  }
  checkUnit("coach.test.ts", "step(situation);");
});
