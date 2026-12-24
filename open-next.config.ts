import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Pages are drawn from live data and cached by worker/index.ts, so no paid or card-only storage is needed.
export default defineCloudflareConfig({});
