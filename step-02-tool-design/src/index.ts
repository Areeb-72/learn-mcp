import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server.ts";

// Created once, when the Worker starts. The handler holds no request data:
// for every request it calls createServer() to build a fresh McpServer.
// We pass the factory itself, never a constructed server.
// Defaults we rely on: route "/mcp", and legacy "stateless" (older clients get
// a fresh server per request too, and no session is kept).
const handler = createMcpHandler(createServer);

export default {
	fetch(request, env, ctx): Promise<Response> {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
