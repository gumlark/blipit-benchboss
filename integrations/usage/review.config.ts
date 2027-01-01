import { mergeConfig } from "vite";
import game from "../../vite.config";
import { shipping, usagePlugin } from "./build";

// Never serve this output as a deployment. The test intercepts every request.
export default mergeConfig(game, {
  plugins: [
    !shipping.enabled &&
      usagePlugin({ enabled: true, profiles: true, recording: true, vercel: true }),
  ],
  build: { outDir: "test-results/usage-review" },
});
