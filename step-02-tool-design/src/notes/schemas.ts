import { z } from "zod";

// Shared by the tools, so every tool checks ids and fields the same way.

export const NoteId = z
	.uuid()
	.describe("The note's id, as returned by list_notes or create_note, for example \"3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b\".");

export const NoteSummarySchema = z.object({
	id: z.string().describe("The note's id. Pass it to get_note or delete_note."),
	title: z.string().describe("The note's title."),
	createdAt: z.string().describe("When the note was created, as an ISO 8601 string in UTC."),
});

export const NoteSchema = NoteSummarySchema.extend({
	body: z.string().describe("The note's full text."),
});

// The hint turns a dead end into a next step for the model.
export function notFound(id: string) {
	return {
		isError: true,
		content: [
			{
				type: "text" as const,
				text: `No note has the id "${id}". Use list_notes to find valid ids.`,
			},
		],
	};
}

// When Workers KV itself fails. The real error goes to the Worker's logs, not
// to the model: it holds internal detail the model can't act on. The model
// gets what happened and what to do next instead.
export function storeFailed(tool: string, error: unknown, advice: string) {
	console.error(`${tool}: notes store failed`, error);
	return {
		isError: true,
		content: [
			{
				type: "text" as const,
				text: `The notes store could not be reached. ${advice}`,
			},
		],
	};
}
