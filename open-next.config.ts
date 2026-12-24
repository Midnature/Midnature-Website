import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Pages are drawn from live data and cached by worker/index.ts, so no paid or card-only storage is needed.
// "npm run build" makes the whole Worker, so OpenNext is told how to build the Next.js part itself (or it would call itself).
export default { ...defineCloudflareConfig({}), buildCommand: "npx next build" };
