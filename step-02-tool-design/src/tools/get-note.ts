import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { NoteId, NoteSchema, notFound, storeFailed } from "../notes/schemas.ts";
import { getNote } from "../notes/store.ts";

const GetNoteInput = z.object({ id: NoteId });

export function registerGetNote(server: McpServer): void {
	server.registerTool(
		"get_note",
		{
			title: "Get a note",
			description:
				"Get one note's full text by its id. Use this when the user wants to read a note. If you only know the title, call list_notes first to find the id.",
			inputSchema: GetNoteInput,
			outputSchema: NoteSchema,
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			let note: Awaited<ReturnType<typeof getNote>>;
			try {
				note = await getNote(id);
			} catch (error) {
				return storeFailed("get_note", error, "Nothing was changed. Try again in a moment.");
			}
			if (!note) return notFound(id);
			return {
				content: [{ type: "text", text: `${note.title}\n\n${note.body}` }],
				structuredContent: note,
			};
		},
	);
}
