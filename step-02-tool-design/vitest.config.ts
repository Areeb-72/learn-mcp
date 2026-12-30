import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Tests run inside the Workers runtime (workerd), using the same
// cloudflare.config.ts as cf dev and cf deploy.
export default defineConfig({
	plugins: [cloudflareTest({ config: true })],
});
