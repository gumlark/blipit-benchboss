import assert from "node:assert/strict";
import { test } from "node:test";
import { finishRun, selection, verify, verifyInventory } from "./browser.mjs";

test("each title runs in exactly one suite per device", () => {
  for (const profile of ["desktop", "phone"]) {
    for (const title of ["save and reload", "keyboard @accessibility", "offline @accessibility"]) {
      const matches = ["accessibility", "gameplay"].filter((suite) => {
        const [command, project, flag, pattern] = selection(suite, profile);
        assert.equal(command, "e2e");
        assert.equal(project, "--project=" + profile);
        return new RegExp(pattern).test(title) === (flag === "--grep");
      });
      assert.deepEqual(matches, [title.includes("@accessibility") ? "accessibility" : "gameplay"]);
    }
  }
  assert.throws(() => selection("unknown", "desktop"));
  assert.throws(() => selection("gameplay", "tablet"));
});

test("a missing, skipped, flaky, expected-failure or wrong-device report cannot pass", () => {
  const pass = {
    projectName: "phone",
    expectedStatus: "passed",
    status: "expected",
    results: [{ status: "passed" }],
  };
  const report = (tests) => ({
    errors: [],
    suites: [{ specs: [], suites: [{ specs: [{ tests }] }] }],
  });
  assert.equal(verify(report([pass]), "phone"), 1);
  assert.throws(() => verify(report([]), "phone"));
  for (const mutation of [
    { status: "skipped" },
    { status: "flaky" },
    { expectedStatus: "failed" },
    { projectName: "desktop" },
    { results: [] },
    { results: [{ status: "timedOut" }] },
  ])
    assert.throws(() => verify(report([pass, { ...pass, ...mutation }]), "phone"));
});

test("one green result cannot conceal missing, duplicate or misrouted tests", () => {
  const spec = (id, title, tags = []) => ({ id, title, tags, tests: [{ projectName: "phone" }] });
  const a = spec("a", "keyboard", ["accessibility"]);
  const b = spec("b", "@accessibility replay");
  const c = spec("c", "season");
  const report = (...specs) => ({ suites: [{ specs }], errors: [] });
  const check = (...specs) =>
    verifyInventory(report(a, b, c), report(...specs), "accessibility", "phone");
  check(b, a);
  verifyInventory(report(a, b, c), report(c), "gameplay", "phone");
  assert.throws(() => check(a), /Missing tests/);
  assert.throws(() => check(a, a), /duplicate/);
  assert.throws(() => check(a, c), /Unexpected/);
});

import { timing } from "./browser-timing.mjs";

test("bounded accessibility concurrency keeps gameplay serial and retries disabled", () => {
  for (const device of ["desktop", "phone"]) {
    assert.ok(selection("accessibility", device).includes("--workers=2"));
    assert.ok(!selection("gameplay", device).some((arg) => arg.startsWith("--workers")));
    assert.ok(!selection("accessibility", device).some((arg) => arg.startsWith("--retries")));
  }
});

test("parallel wall time stays separate from summed attempts, including retries", () => {
  const result = timing({
    suites: [
      {
        specs: [],
        suites: [
          {
            specs: [
              {
                file: "radio.spec.ts",
                line: 7,
                tests: [{ results: [{ duration: 2200 }, { duration: 1100 }] }],
              },
            ],
          },
        ],
      },
    ],
    stats: { duration: 3000 },
  });
  assert.match(result, /2 attempts, 3.0s elapsed, 3.3s summed/);
  assert.match(result, /radio.spec.ts:7 .*2.2[\s\S]*1.1/);
});

test("failed Playwright jobs report available timings and keep failing", () => {
  const original = process.exitCode;
  try {
    const diagnostics = [];
    finishRun(
      2,
      () => ({ duration: 90000 }),
      (report) => diagnostics.push(report.duration),
    );
    assert.deepEqual(diagnostics, [90000]);
    assert.equal(process.exitCode, 2);
    assert.throws(() => finishRun(null, () => JSON.parse("")), SyntaxError);
    assert.equal(process.exitCode, 1);
  } finally {
    process.exitCode = original;
  }
});
