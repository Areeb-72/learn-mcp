import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { createServer } from "../src/server.ts";

// Proves the server keeps no request state: many calls at the same moment,
// each with a different name, must each get back their own greeting.

const PROTOCOL_VERSION = "2026-07-28";

type GreetResult = {
	content: Array<{ type: string; text: string }>;
	structuredContent: { greeting: string };
};

type JsonRpcResponse = {
	jsonrpc: "2.0";
	id: number;
	result?: GreetResult;
	error?: { code: number; message: string };
};

// One tools/call request to greet, in the 2026-07-28 shape: no session,
// the protocol version and client capabilities travel with the request.
function greetRequest(id: number, name: string): Request {
	return new Request("http://localhost/mcp", {
		method: "POST",
		headers: {
			// A Request built in a test has no Host header, and the handler
			// rejects requests without one (real clients always send it).
			Host: "localhost",
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
			"MCP-Protocol-Version": PROTOCOL_VERSION,
			"Mcp-Method": "tools/call",
			"Mcp-Name": "greet",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id,
			method: "tools/call",
			params: {
				name: "greet",
				arguments: { name },
				_meta: {
					"io.modelcontextprotocol/protocolVersion": PROTOCOL_VERSION,
					"io.modelcontextprotocol/clientCapabilities": {},
				},
			},
		}),
	});
}

// The handler may answer as plain JSON or as a short SSE stream; read either.
async function readJsonRpc(response: Response): Promise<JsonRpcResponse> {
	const text = await response.text();
	if (!response.headers.get("Content-Type")?.includes("text/event-stream")) {
		return JSON.parse(text) as JsonRpcResponse;
	}
	const dataLine = text
		.split("\n")
		.filter((line) => line.startsWith("data:"))
		.map((line) => line.slice("data:".length).trim())
		.find((data) => data.includes('"jsonrpc"'));
	if (!dataLine) throw new Error(`No JSON-RPC message in SSE response: ${text}`);
	return JSON.parse(dataLine) as JsonRpcResponse;
}

describe("stateless /mcp", () => {
	// The concurrency test below passes even with one shared server, because
	// greet is a pure function. This test catches a shared server directly.
	it("builds a new McpServer every time the factory is called", () => {
		expect(createServer()).not.toBe(createServer());
	});

	it("answers 20 concurrent greet calls, each with its own name", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `Customer ${String(i + 1).padStart(2, "0")}`);

		// Fire all 20 at once, so the Worker handles them at the same time.
		const responses = await Promise.all(
			names.map((name, i) => exports.default.fetch(greetRequest(i + 1, name))),
		);
		const messages = await Promise.all(responses.map(readJsonRpc));

		messages.forEach((message, i) => {
			const name = names[i];
			expect(responses[i]?.status).toBe(200);
			expect(message.error).toBeUndefined();
			expect(message.id).toBe(i + 1);

			const greeting = message.result?.structuredContent.greeting;
			expect(greeting).toBe(`Hello, ${name}! Welcome to Stockroom.`);
			expect(message.result?.content[0]?.text).toBe(greeting);

			// No other caller's name may appear in this reply.
			for (const other of names) {
				if (other !== name) expect(greeting).not.toContain(other);
			}
		});
		// The first request loads the Worker cold (about 2 seconds here), so allow more than the 5-second default.
	}, 15_000);
});
