import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { NoteId, notFound, storeFailed } from "../notes/schemas.ts";
import { deleteNote } from "../notes/store.ts";

const DeleteNoteInput = z.object({ id: NoteId });

const DeleteNoteOutput = z.object({
	id: z.string().describe("The id of the note that was deleted."),
	deleted: z.literal(true).describe("Always true: the note is gone."),
});

export function registerDeleteNote(server: McpServer): void {
	server.registerTool(
		"delete_note",
		{
			title: "Delete a note",
			description:
				"Permanently delete one note by its id. It cannot be undone. Use this only when the user asks to delete or remove a specific note. If you only know the title, call list_notes first to find the id.",
			inputSchema: DeleteNoteInput,
			outputSchema: DeleteNoteOutput,
			// destructiveHint makes the host ask the user before the call.
			// A confirmation inside the tool (elicitation) comes in step 16.
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				// Deleting the same note again changes nothing more.
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ id }) => {
			let deleted: boolean;
			try {
				deleted = await deleteNote(id);
			} catch (error) {
				// delete_note is idempotent, so a retry is safe.
				return storeFailed(
					"delete_note",
					error,
					"The note may not have been deleted. It is safe to call delete_note again with the same id.",
				);
			}
			if (!deleted) return notFound(id);
			return {
				content: [{ type: "text", text: `Deleted note ${id}.` }],
				structuredContent: { id, deleted: true as const },
			};
		},
	);
}
