// Production and PR snapshots already carry the original, tested source in public/.
// Staging builds directly from main, so Vercel's SHA is the source revision.
import { readFileSync, writeFileSync } from "node:fs";

if (process.env.VERCEL_GIT_COMMIT_REF === "main") {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Missing staging commit");
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  writeFileSync("dist/version.json", JSON.stringify({ version, sha }) + "\n");
}
