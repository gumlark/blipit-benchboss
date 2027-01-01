import { defineConfig } from "@playwright/test";
import game from "../../playwright.config";
export default defineConfig({
  ...game,
  testDir: ".",
  testMatch: "consent.spec.ts",
  webServer: undefined,
  outputDir: "../../test-results/usage-checks",
  use: {
    ...game.use,
    trace: "off",
    launchOptions: { ...game.use?.launchOptions, executablePath: process.env.SHELL_BIN },
  },
});
