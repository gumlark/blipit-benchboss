import type { Plugin } from "vite";

// Deliberate source gates. No URL, storage value or public environment variable
// can switch a released game on. The review build uses its own output folder.
export const shipping = { enabled: false, profiles: false, recording: false, vercel: false };
export function usagePlugin(gates: typeof shipping): Plugin | false {
  if (!gates.enabled) return false;
  return {
    name: "benchboss-usage",
    config: () => ({ define: { __BENCH_USAGE__: JSON.stringify(gates) } }),
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html.replace(
          '<script type="module" src="/src/main.tsx">',
          '<script type="module" src="/integrations/usage/boot.ts"></script>\n    <script type="module" src="/src/main.tsx">',
        );
      },
    },
  };
}
