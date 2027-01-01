import { shipping, usagePlugin } from "./integrations/usage/build";
import { releasesIn } from "./scripts/release";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import type { Plugin } from "vite";
import { arenaFiles } from "./src/arenaOffline";

// Read final Rollup filenames, including their content hashes. Write this
// build's list over the public development inventory in the output only.
const releases = releasesIn(readFileSync("CHANGELOG.md", "utf8"));
const arenaManifest: Plugin = {
  name: "ice-arena-files",
  apply: "build",
  generateBundle(_, bundle) {
    this.emitFile({
      type: "asset",
      fileName: "release-notes.json",
      source: JSON.stringify(releases),
    });
    const chunks = Object.keys(bundle)
      .filter((path) => /^assets\/(arena|three)-.*\.js$/.test(path))
      .map((path) => "/" + path);
    const people = readdirSync("public/people", { recursive: true, encoding: "utf8" })
      .filter((path) => /\.(bin|glb|webp)$/.test(path))
      .map((path) => "/people/" + path.replaceAll("\\", "/"));
    this.emitFile({
      type: "asset",
      fileName: "arena-files.json",
      source: JSON.stringify(arenaFiles([...chunks, ...people])),
    });
  },
};
// The offline manager can check files against this release even if the
// active worker still has a prior voice manifest.
const audio = readdirSync("public/voices")
  .filter((n) => /\.mp3$|^manifest\.json$/.test(n))
  .map((name) => {
    const path = "/voices/" + name;
    const bytes = readFileSync("public" + path);
    return { path, bytes: bytes.length, digest: createHash("sha256").update(bytes).digest("hex") };
  });
const config = {
  define: { __ICE_AUDIO__: JSON.stringify(audio), __ICE_RELEASES__: JSON.stringify(releases) },
  plugins: [
    usagePlugin(shipping),
    react(),
    arenaManifest,
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      injectRegister: false,
      manifest: false,
      injectManifest: {
        globPatterns: [
          "**/*.{js,css,html,svg,webmanifest,woff2,png,jpg,webp}",
          "big-chew.mp3",
          "assets/homeScore-*.mp3",
          "arena-files.json",
        ],
        globIgnores: ["people/**", "assets/arena-*", "assets/three-*", "staging-sign-in.html"],
        maximumFileSizeToCacheInBytes: 6000000,
      },
    }),
  ],
  build: {
    rollupOptions: {
      input: { index: "index.html", recover: "recover.html" },
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id: string) {
          if (id.includes("/node_modules/three/")) return "three";
          if (
            (id.includes("/packages/scene3d/src/") &&
              !id.endsWith("cameras.ts") &&
              !id.endsWith("coverage.ts")) ||
            id.includes("/sports-core/src/stage")
          )
            return "arena";
        },
      },
    },
  },
  test: {
    allowOnly: !process.env.CI,
    coverage: {
      // The draft job excludes real simulations, databases and models.
      thresholds:
        process.env.HOCKEY_UNIT_COVERAGE === "1"
          ? { statements: 40, lines: 40, functions: 59, branches: 88 }
          : { statements: 70, lines: 70, functions: 68, branches: 88 },
      provider: "v8",
      include: ["packages/*/src/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
      exclude: ["**/*.test.ts", "**/*.test.tsx", "**/dist/**"],
      reporter: ["text-summary", "html", "json-summary"],
    },
    isolate: true,
    setupFiles: ["./fixtures/unit-guard.ts"],
    reporters: ["default", "./scripts/test-policy.mjs"],
    include: [
      "packages/*/src/**/*.test.{ts,tsx}",
      "src/**/*.test.{ts,tsx}",
      "fixtures/**/*.test.{ts,tsx}",
    ],
  },
};
export default defineConfig(config);
