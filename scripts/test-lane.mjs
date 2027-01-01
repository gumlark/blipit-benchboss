import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { integration } from "./test-policy.mjs";

export function select(files, lane) {
  if (!["unit", "integration"].includes(lane)) throw new Error("Choose unit or integration");
  const selected = files.filter((file) => integration(file) === (lane === "integration"));
  if (!selected.length) throw new Error("Empty " + lane + " selection");
  return selected.sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [lane, option, ...extra] = process.argv.slice(2);
  if (extra.length || (option && option !== "--list")) throw new Error("Expected only --list");
  const files = globSync([
    "src/**/*.test.{ts,tsx}",
    "packages/*/src/**/*.test.{ts,tsx}",
    "fixtures/**/*.test.{ts,tsx}",
  ]);
  const tests = select(
    files.map((file) => file.replaceAll("\\", "/")),
    lane,
  );
  if (option) console.log(tests.join("\n"));
  else {
    const result = spawnSync(
      process.execPath,
      [".yarn/releases/yarn-4.19.0.cjs", "test", ...tests],
      {
        stdio: "inherit",
      },
    );
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
}
