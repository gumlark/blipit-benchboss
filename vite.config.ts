import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: "/",
  plugins: [react()],
  resolve: {
    alias: {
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
