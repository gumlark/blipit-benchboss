// Node 24. Render from the exact same copy the announcers use.
import { spawnSync } from "node:child_process";
import {
  calls,
  analysis,
  publicAddress,
  teamScore,
  minutes,
  seconds,
  surname,
} from "../packages/broadcast/src/lexicon.ts";
import "tsx/esm";

const { nicknames, last } = await import("../packages/league/src/roster.ts");
const range = (count, fn) => Array.from({ length: count }, (_, n) => fn(n));
const lines = {
  play_by_play: [
    ...Object.values(calls).flat(),
    ...last.map(surname),
    ...nicknames.flat().map((n) => n + "."),
    ...range(21, (n) => teamScore(0, n)),
    ...range(21, (n) => teamScore(1, n)),
    ...range(20, (n) => minutes(n + 1)),
    ...range(60, seconds),
  ],
  color: Object.values(analysis).flat(),
  pa: Object.values(publicAddress).flat(),
};
const processResult = spawnSync(process.env.ICE_PYTHON || "python", ["scripts/render-voices.py"], {
  stdio: ["pipe", "inherit", "inherit"],
  input: JSON.stringify(lines),
});
if (processResult.error) throw processResult.error;
process.exitCode = processResult.status ?? 1;
