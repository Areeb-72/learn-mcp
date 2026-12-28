import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const GetTimeInput = z.object({
	timezone: z
		.string()
		.trim()
		.min(1)
		.max(64)
		.optional()
		.describe(
			"An IANA timezone name, for example \"Asia/Karachi\" or \"America/New_York\". Leave it out for UTC.",
		),
});

const GetTimeOutput = z.object({
	timezone: z.string().describe("The IANA timezone the time is shown in."),
	localTime: z.string().describe("The current date and time in that timezone, readable by a person."),
	utc: z.string().describe("The same moment in UTC, as an ISO 8601 string."),
});

// Intl throws a RangeError for a timezone it doesn't know.
function isValidTimezone(timezone: string): boolean {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone: timezone });
		return true;
	} catch {
		return false;
	}
}

export function registerGetTime(server: McpServer): void {
	server.registerTool(
		"get_time",
		{
			title: "Get the current time",
			description:
				"Get the current date and time, in UTC or in a given IANA timezone. Use this when the user asks what time or date it is, anywhere. For a city, pass its IANA timezone (Lahore is \"Asia/Karachi\").",
			inputSchema: GetTimeInput,
			outputSchema: GetTimeOutput,
			annotations: { readOnlyHint: true, openWorldHint: false },
		},
		async ({ timezone = "UTC" }) => {
			if (!isValidTimezone(timezone)) {
				// A clear, recoverable error: the model can retry with a valid name.
				return {
					isError: true,
					content: [
						{
							type: "text",
							text: `"${timezone}" is not a known IANA timezone. Use a name like "Asia/Karachi" or "Europe/London".`,
						},
					],
				};
			}
			const now = new Date();
			const localTime = new Intl.DateTimeFormat("en-GB", {
				timeZone: timezone,
				dateStyle: "full",
				timeStyle: "long",
			}).format(now);
			const result = { timezone, localTime, utc: now.toISOString() };
			// For UTC the formatted time already ends in "UTC", so don't repeat it.
			const text = timezone === "UTC" ? `It is ${localTime}.` : `It is ${localTime} (${timezone}).`;
			return {
				content: [{ type: "text", text }],
				structuredContent: result,
			};
		},
	);
}
