import { appendFileSync } from "node:fs";

export function timing(report) {
  const rows = [];
  function visit(suite) {
    for (const spec of suite.specs) {
      for (const test of spec.tests) {
        for (const result of test.results)
          rows.push({
            location: spec.file.replace(/[^\w./-]/g, "_") + ":" + spec.line,
            duration: result.duration,
          });
      }
    }
    suite.suites?.forEach(visit);
  }
  report.suites.forEach(visit);
  const total = rows.reduce((sum, row) => sum + row.duration, 0);
  const seconds = (ms) => (ms / 1000).toFixed(1);
  return [
    rows.length +
      " attempts, " +
      seconds(report.stats.duration) +
      "s elapsed, " +
      seconds(total) +
      "s summed test time.",
    "",
    "Slowest attempts | Seconds",
    "--- | ---:",
    ...rows
      .sort((a, b) => b.duration - a.duration)
      .slice(0, 10)
      .map((row) => row.location + " | " + seconds(row.duration)),
  ].join("\n");
}

// Keep Playwright call details out of logs. Group by operation, never by argument.
export default class Profile {
  totals = new Map();
  onStepEnd(_test, _result, step) {
    if (step.category !== "pw:api" && step.category !== "expect") return;
    if (step.steps.length) return;
    const key =
      step.category === "expect"
        ? "assertions"
        : /^(?:page\.)?(?:goto|reload|navigate)\b/i.test(step.title)
          ? "navigation"
          : /^(?:(?:page|frame|locator)\.)?evaluate/i.test(step.title)
            ? "page evaluation (includes axe)"
            : "other browser actions";
    this.totals.set(key, (this.totals.get(key) ?? 0) + step.duration);
  }
  onEnd() {
    for (const [name, ms] of this.totals)
      console.log(name, (ms / 1000).toFixed(1) + "s summed across workers");
  }
}

export function summarize(report, suite, profile) {
  const summary = "### " + suite + " on " + profile + "\n\n" + timing(report) + "\n";
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
