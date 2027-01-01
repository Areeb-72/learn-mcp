import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { NoteSummarySchema, storeFailed } from "../notes/schemas.ts";
import { listNotes } from "../notes/store.ts";

const ListNotesInput = z.object({
	limit: z
		.number()
		.int()
		.min(1)
		.max(50)
		.default(20)
		.describe("How many notes to return in this page. 1 to 50, default 20."),
	cursor: z
		.string()
		.min(1)
		.max(1024)
		.optional()
		.describe("The nextCursor from the previous list_notes result, to get the next page. Leave it out for the first page."),
});

const ListNotesOutput = z.object({
	notes: z.array(NoteSummarySchema).describe("Short summaries of the notes in this page, in id order."),
	nextCursor: z
		.string()
		.optional()
		.describe("Pass this as cursor to get the next page. Missing when there are no more notes."),
});

export function registerListNotes(server: McpServer): void {
	server.registerTool(
		"list_notes",
		{
			title: "List notes",
			description:
				"List the saved notes as short summaries (id, title, creation date), one page at a time, in id order. Use this to see which notes exist or to find a note's id. Does not return the note text: use get_note with an id for that.",
			inputSchema: ListNotesInput,
			outputSchema: ListNotesOutput,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ limit, cursor }) => {
			let result: Awaited<ReturnType<typeof listNotes>>;
			try {
				result = await listNotes(limit, cursor);
			} catch (error) {
				// A cursor is opaque and can expire, so with a cursor the likely fix is to start over.
				const advice = cursor
					? "The cursor may be invalid or expired. Call list_notes without a cursor to start from the first page."
					: "Nothing was changed. Try again in a moment.";
				return storeFailed("list_notes", error, advice);
			}
			const lines = result.notes.map((note) => `- ${note.title} (id ${note.id}, ${note.createdAt})`);
			const more = result.nextCursor ? "\nMore notes exist: call list_notes again with the nextCursor." : "";
			const text =
				result.notes.length === 0
					? "No notes found."
					: `${result.notes.length} note(s):\n${lines.join("\n")}${more}`;
			return {
				content: [{ type: "text", text }],
				structuredContent: result,
			};
		},
	);
}
