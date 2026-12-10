import type { CalendarEvent } from "@dashboard/core/calendar-event";
import type { ActivityItem } from "@dashboard/core/insights";
import { formatDuration } from "#/lib/time";

const minutes = (e: CalendarEvent, until: number) =>
	Math.max(
		0,
		(Math.min(Date.parse(e.end), until) - Date.parse(e.start)) / 60_000,
	);

/**
 * Shared by every calendar integration (they map into `CalendarEvent`).
 * Pure: meetings that started in [from, to) → activity. All-day events
 * aren't meetings.
 */
export function meetingActivity(
	events: readonly CalendarEvent[],
	from: Date,
	to: Date,
	source: string,
): ActivityItem[] {
	return events
		.filter((e) => {
			const start = Date.parse(e.start);
			return !e.allDay && start >= from.getTime() && start < to.getTime();
		})
		.map((e) => ({
			id: `${e.id}:meeting`,
			source,
			kind: "meeting" as const,
			title: e.title,
			url: e.url,
			detailRef: e.detailRef,
			at: new Date(e.start).toISOString(),
			context: [
				formatDuration(minutes(e, Date.parse(e.end))),
				e.attendees?.length ? `${e.attendees.length + 1} people` : undefined,
			]
				.filter(Boolean)
				.join(" · "),
		}));
}
