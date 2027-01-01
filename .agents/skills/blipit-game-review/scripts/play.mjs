// Run existing hockey journeys against Playwright's local production server.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const journeys = new Map([
  ["coach", "e2e/game.spec.ts"],
  ["offline", "e2e/offline-broadcast.spec.ts"],
  ["backup", "e2e/backup.spec.ts"],
  ["install", "e2e/installation.spec.ts"],
]);
const [task, project, mode, ...extra] = process.argv.slice(2);
if (
  !journeys.has(task) ||
  !["phone", "desktop"].includes(project) ||
  ![undefined, "--plan"].includes(mode) ||
  extra.length
) {
  console.error("Usage: play.mjs coach|offline|backup|install phone|desktop [--plan]");
  process.exit(2);
}
const yarn = ".yarn/releases/yarn-4.19.0.cjs";
const spec = journeys.get(task);
for (const path of [yarn, spec, "playwright.config.ts"])
  if (!existsSync(root + path)) throw new Error("Missing " + path);
const args = [yarn, "e2e", spec, "--project=" + project];
if (task === "coach") args.push("--grep", "studio intro, live bench decisions, named save");
if (mode === "--plan") console.log("node", ...args.map((arg) => arg.includes(" ") ? JSON.stringify(arg) : arg));
else {
  if (!existsSync(root + "dist/index.html")) throw new Error("Run yarn build first");
  const run = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (run.error) throw run.error;
  process.exitCode = run.status ?? 1;
}
