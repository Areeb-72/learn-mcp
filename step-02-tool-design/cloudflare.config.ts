import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		// Each step deploys as its own Worker, so earlier steps stay live while they are graded.
		name: "learn-mcp-step-02",
		// Today's date in UTC. Node.js compatibility is on by default from 2026-08-04, so no flag is needed.
		compatibilityDate: "2026-12-30",
		entrypoint,
		env: {
			// The notes live in Workers KV, which every copy of the Worker can read.
			// Before deploying, create the namespace (npx cf kv namespaces create learn-mcp-step-02-notes)
			// and add its ID here: bindings.kv({ id: "<namespace id>" }).
			// Local dev and tests use a local KV store, so they work without an ID.
			NOTES: bindings.kv({ id: "e8a94f8ebb5e43049cd156953f097b2b" }),
		},
		// Logs help when a client can't connect. Traces come in step 17.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
});
