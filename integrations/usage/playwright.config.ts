import { defineConfig } from "@playwright/test";
import game from "../../playwright.config";
process.env.BENCH_REVIEW_ARTIFACT="1";
export default defineConfig({
  ...game,
  testDir: "../../e2e",
  testMatch: "consent.spec.ts",
  webServer: undefined,
  outputDir: "../../test-results/usage-checks",
  use: {
    ...game.use,
    trace: "off",
    launchOptions: { ...game.use?.launchOptions, executablePath: process.env.SHELL_BIN },
  },
});
