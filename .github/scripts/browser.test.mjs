import assert from "node:assert/strict";
import { test } from "node:test";
import { selection, verify, verifyInventory } from "./browser.mjs";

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
