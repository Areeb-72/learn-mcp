import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { NoteSummarySchema, storeFailed } from "../notes/schemas.ts";
import { createNote } from "../notes/store.ts";

const CreateNoteInput = z.object({
	title: z
		.string()
		.trim()
		.min(1)
		.max(120)
		.describe("A short title for the note, 1 to 120 characters, for example \"Call with Ali Traders\"."),
	body: z
		.string()
		.trim()
		.min(1)
		.max(5000)
		.describe("The note's full text, 1 to 5,000 characters."),
});

export function registerCreateNote(server: McpServer): void {
	server.registerTool(
		"create_note",
		{
			title: "Create a note",
			description:
				"Save a new note with a title and text. Use this when the user asks to write down, save or remember something as a note. Each call creates a new note with a new id, so call it once per note. Cannot change an existing note.",
			inputSchema: CreateNoteInput,
			outputSchema: NoteSummarySchema,
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				// Calling it twice makes two notes.
				idempotentHint: false,
				openWorldHint: false,
			},
		},
		async ({ title, body }) => {
			let note: Awaited<ReturnType<typeof createNote>>;
			try {
				note = await createNote(title, body);
			} catch (error) {
				// create_note is not idempotent, so a blind retry could make two notes.
				return storeFailed(
					"create_note",
					error,
					"The note may not have been saved. Call list_notes to check before trying again, so it isn't saved twice.",
				);
			}
			const summary = { id: note.id, title: note.title, createdAt: note.createdAt };
			return {
				content: [{ type: "text", text: `Created note "${note.title}" with id ${note.id}.` }],
				structuredContent: summary,
			};
		},
	);
}
