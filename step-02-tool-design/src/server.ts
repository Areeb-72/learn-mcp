import { McpServer } from "@modelcontextprotocol/server";
import { registerGetTime } from "./tools/get-time.ts";
import { registerGreet } from "./tools/greet.ts";

// The factory. createMcpHandler calls it once per request, so every request
// gets its own McpServer and its own tool registrations. Nothing here is
// shared between requests.
export function createServer(): McpServer {
	const server = new McpServer({ name: "learn-mcp-step-02", version: "1.0.0" });
	registerGreet(server);
	registerGetTime(server);
	return server;
}
