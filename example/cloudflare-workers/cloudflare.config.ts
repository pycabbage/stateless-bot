import { bindings, defineConfig, exports } from "cf/config"
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" }

export default defineConfig({
  worker: {
    name: "cloudflare-workers",
    compatibilityDate: "2026-10-06",
    entrypoint,
    // Keyed by the exported class name. The Worker starts it through `exports` from "cloudflare:workers".
    exports: {
      PingWorkflow: exports.workflow({ name: "ping-workflow" }),
    },
    // Local values go in .dev.vars
    env: {
      DISCORD_PUBLIC_KEY: bindings.secret(),
      DISCORD_BOT_TOKEN: bindings.secret(),
    },
  },
})
