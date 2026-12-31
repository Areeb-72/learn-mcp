import { env } from "cloudflare:workers";

// All Workers KV access for notes lives here, so the tools never touch KV
// directly. Nothing is kept in the Worker's memory: Cloudflare runs many
// copies of the Worker and stops them at any time, so a note held in one
// copy's memory would be missing from the next call. KV is shared by all copies.
//
// KV is eventually consistent: a change can take up to a minute to reach
// other locations. That is fine for notes. Business data moves to Postgres in step 5.

const PREFIX = "note:";

export type Note = {
	id: string;
	title: string;
	body: string;
	createdAt: string;
};

export type NoteSummary = Pick<Note, "id" | "title" | "createdAt">;

// Saved as KV metadata next to each note, so listing reads summaries from one
// list call instead of opening every note.
type NoteMetadata = Pick<Note, "title" | "createdAt">;

// The value stored under each key. The id is the key itself.
type StoredNote = Omit<Note, "id">;

function keyFor(id: string): string {
	return `${PREFIX}${id}`;
}

export async function createNote(title: string, body: string): Promise<Note> {
	const id = crypto.randomUUID();
	const createdAt = new Date().toISOString();
	const stored: StoredNote = { title, body, createdAt };
	const metadata: NoteMetadata = { title, createdAt };
	await env.NOTES.put(keyFor(id), JSON.stringify(stored), { metadata });
	return { id, ...stored };
}

export async function getNote(id: string): Promise<Note | null> {
	const stored = await env.NOTES.get<StoredNote>(keyFor(id), "json");
	return stored ? { id, ...stored } : null;
}

// KV returns keys in key order, so notes come back in id order, not by date.
export async function listNotes(
	limit: number,
	cursor?: string,
): Promise<{ notes: NoteSummary[]; nextCursor?: string }> {
	const page = await env.NOTES.list<NoteMetadata>({ prefix: PREFIX, limit, cursor });
	const notes = page.keys.map((key) => ({
		id: key.name.slice(PREFIX.length),
		title: key.metadata?.title ?? "(untitled)",
		createdAt: key.metadata?.createdAt ?? "",
	}));
	return page.list_complete ? { notes } : { notes, nextCursor: page.cursor };
}

// Returns false when there was no such note, so the tool can say so.
export async function deleteNote(id: string): Promise<boolean> {
	const key = keyFor(id);
	// Check first: KV delete succeeds silently even when the key is missing.
	const existing = await env.NOTES.get(key);
	if (existing === null) return false;
	await env.NOTES.delete(key);
	return true;
}
