import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: "/",
  plugins: [
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      injectRegister: false,
      manifest: false,
      injectManifest: { globPatterns: ["**/*.{js,css,html,svg,webmanifest}"] },
    }),
  ],
  resolve: {
    alias: {
      "@blipit/design/tokens.css": `${root}packages/design/src/tokens.css`,
      "@blipit/design/components.css": `${root}packages/design/src/components.css`,
      "@blipit/engine": `${root}packages/engine/src/index.ts`,
      "@blipit/league": `${root}packages/league/src/index.ts`,
      "@blipit/broadcast": `${root}packages/broadcast/src/index.ts`,
      "@blipit/design": `${root}packages/design/src/index.ts`,
    },
  },
  server: { host: "0.0.0.0", port: 5173 },
  test: {
    include: ["packages/*/src/**/*.test.ts", "src/**/*.test.ts"],
  },
});
