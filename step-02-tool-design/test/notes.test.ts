import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer } from "../src/server.ts";

// Tests call the Worker through /mcp, exactly as a client would, against
// the local KV store the Vitest plugin provides. No Cloudflare account needed.

const PROTOCOL_VERSION = "2026-07-28";

type ToolResult = {
	content: Array<{ type: string; text: string }>;
	structuredContent?: Record<string, unknown>;
	isError?: boolean;
};

type JsonRpcResponse = {
	jsonrpc: "2.0";
	id: number;
	result?: ToolResult;
	error?: { code: number; message: string };
};

type NoteSummary = { id: string; title: string; createdAt: string };

let nextId = 1;

// One tools/call request in the 2026-07-28 shape: no session, the protocol
// version and client capabilities travel with the request.
function toolRequest(name: string, args: Record<string, unknown>): Request {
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
			"Mcp-Name": name,
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: nextId++,
			method: "tools/call",
			params: {
				name,
				arguments: args,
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

async function callTool(name: string, args: Record<string, unknown>): Promise<JsonRpcResponse> {
	const response = await exports.default.fetch(toolRequest(name, args));
	expect(response.status).toBe(200);
	return readJsonRpc(response);
}

// A successful call: no protocol error, no tool error, and structured content.
async function callOk<T>(name: string, args: Record<string, unknown>): Promise<T> {
	const message = await callTool(name, args);
	expect(message.error).toBeUndefined();
	expect(message.result?.isError).toBeFalsy();
	return message.result?.structuredContent as T;
}

// Bad input may be refused as a protocol error or as a tool error; either is a refusal.
function expectRefused(message: JsonRpcResponse): void {
	expect(message.error !== undefined || message.result?.isError === true).toBe(true);
}

async function createNote(title: string, body: string): Promise<NoteSummary> {
	return callOk<NoteSummary>("create_note", { title, body });
}

// Follows nextCursor until the last page and returns every summary.
async function listAll(limit: number): Promise<{ notes: NoteSummary[]; pages: number }> {
	const notes: NoteSummary[] = [];
	let cursor: string | undefined;
	let pages = 0;
	do {
		const page = await callOk<{ notes: NoteSummary[]; nextCursor?: string }>(
			"list_notes",
			cursor ? { limit, cursor } : { limit },
		);
		expect(page.notes.length).toBeLessThanOrEqual(limit);
		notes.push(...page.notes);
		cursor = page.nextCursor;
		pages++;
	} while (cursor);
	return { notes, pages };
}

describe("stateless server", () => {
	it("builds a new McpServer every time the factory is called", () => {
		expect(createServer()).not.toBe(createServer());
	});
});

describe("create_note and get_note", () => {
	it("saves a note and returns its full text by id", async () => {
		const created = await createNote("Call with Ali Traders", "They want 40 cartons by Friday.");
		expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
		expect(created.title).toBe("Call with Ali Traders");

		const note = await callOk<NoteSummary & { body: string }>("get_note", { id: created.id });
		expect(note).toEqual({ ...created, body: "They want 40 cartons by Friday." });
	});

	it("refuses an empty title, a title over 120 characters and an empty body", async () => {
		expectRefused(await callTool("create_note", { title: "   ", body: "text" }));
		expectRefused(await callTool("create_note", { title: "x".repeat(121), body: "text" }));
		expectRefused(await callTool("create_note", { title: "Title", body: "" }));
	});

	it("refuses an id that is not a UUID", async () => {
		expectRefused(await callTool("get_note", { id: "not-a-uuid" }));
		expectRefused(await callTool("delete_note", { id: "not-a-uuid" }));
	});

	it("returns a recoverable error that points to list_notes for an unknown id", async () => {
		const unknown = crypto.randomUUID();
		for (const tool of ["get_note", "delete_note"]) {
			const message = await callTool(tool, { id: unknown });
			expect(message.result?.isError).toBe(true);
			expect(message.result?.content[0]?.text).toContain("list_notes");
		}
	});
});

describe("list_notes", () => {
	it("pages through every note with nextCursor, with no duplicates", async () => {
		const before = (await listAll(50)).notes.length;
		const created = await Promise.all(
			[1, 2, 3, 4, 5].map((n) => createNote(`Paging note ${n}`, `Body ${n}`)),
		);

		const { notes, pages } = await listAll(2);
		const ids = notes.map((note) => note.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids.length).toBe(before + 5);
		expect(pages).toBeGreaterThanOrEqual(3);
		for (const note of created) expect(ids).toContain(note.id);

		// Summaries only: no note text in the list.
		for (const note of notes) expect(note).not.toHaveProperty("body");

		// Notes come back in id order.
		expect(ids).toEqual([...ids].sort());
	});

	it("refuses a limit outside 1 to 50", async () => {
		expectRefused(await callTool("list_notes", { limit: 0 }));
		expectRefused(await callTool("list_notes", { limit: 51 }));
	});
});

describe("delete_note", () => {
	it("deletes a note so get_note no longer finds it", async () => {
		const created = await createNote("Temporary", "Delete me.");
		const result = await callOk<{ id: string; deleted: boolean }>("delete_note", { id: created.id });
		expect(result).toEqual({ id: created.id, deleted: true });

		const message = await callTool("get_note", { id: created.id });
		expect(message.result?.isError).toBe(true);
	});
});

describe("concurrent calls", () => {
	// Proves no request state is shared: 20 notes created at the same moment
	// must each come back with their own text.
	it("keeps 20 notes created at the same time separate", async () => {
		const bodies = Array.from({ length: 20 }, (_, i) => `Order note ${String(i + 1).padStart(2, "0")}`);
		const created = await Promise.all(bodies.map((body) => createNote(body, body)));

		expect(new Set(created.map((note) => note.id)).size).toBe(20);
		const notes = await Promise.all(
			created.map((note) => callOk<{ body: string }>("get_note", { id: note.id })),
		);
		notes.forEach((note, i) => expect(note.body).toBe(bodies[i]));
		// The first request loads the Worker cold, so allow more than the 5-second default.
	}, 15_000);
});

describe("when Workers KV fails", () => {
	// Make one KV method fail on purpose, as a real outage or rate limit would.
	// The tool must return a recoverable error, never the raw KV message.
	const KV_ERROR = "KV internal error 10001: do not show this to the model";

	afterEach(() => {
		vi.restoreAllMocks();
	});

	function expectStoreError(message: JsonRpcResponse, advice: string): void {
		expect(message.error).toBeUndefined();
		expect(message.result?.isError).toBe(true);
		const text = message.result?.content[0]?.text ?? "";
		expect(text).toContain("The notes store could not be reached.");
		expect(text).toContain(advice);
		expect(text).not.toContain(KV_ERROR);
	}

	it("get_note says nothing changed and to try again", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(env.NOTES, "get").mockRejectedValue(new Error(KV_ERROR));
		expectStoreError(await callTool("get_note", { id: crypto.randomUUID() }), "Try again in a moment.");
	}, 15_000);

	it("create_note says to check list_notes before retrying, so it isn't saved twice", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(env.NOTES, "put").mockRejectedValue(new Error(KV_ERROR));
		expectStoreError(await callTool("create_note", { title: "T", body: "B" }), "Call list_notes to check");
	}, 15_000);

	it("delete_note says a retry with the same id is safe", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(env.NOTES, "get").mockRejectedValue(new Error(KV_ERROR));
		expectStoreError(await callTool("delete_note", { id: crypto.randomUUID() }), "safe to call delete_note again");
	}, 15_000);

	it("list_notes with a cursor says to start again without one", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(env.NOTES, "list").mockRejectedValue(new Error(KV_ERROR));
		expectStoreError(
			await callTool("list_notes", { cursor: "expired-cursor" }),
			"Call list_notes without a cursor",
		);
		expectStoreError(await callTool("list_notes", {}), "Try again in a moment.");
	}, 15_000);

	it("logs the real KV error for the developer", async () => {
		const log = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(env.NOTES, "get").mockRejectedValue(new Error(KV_ERROR));
		await callTool("get_note", { id: crypto.randomUUID() });
		expect(log).toHaveBeenCalledWith("get_note: notes store failed", expect.objectContaining({ message: KV_ERROR }));
	}, 15_000);
});
