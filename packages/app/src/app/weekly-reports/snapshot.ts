import { minutesOfDay } from "@dashboard/platform/preferences";
import { z } from "zod";
import type { Bar } from "#/components/charts/bars";
import type { StandupFormat } from "#/lib/standup";
import { type Week, weekOf } from "#/lib/weeks";
import type { ReviewProject } from "../daily-review/build-review";
import type { PeriodStats } from "../trends/period-stats";
import { statLines, weeklyReport } from "../weekly-review/build-week";

/**
 * A saved weekly report: what the Weekly review showed at the moment it was
 * saved, frozen. Stored as JSON (encrypted) and never changed; `version`
 * lets later versions of the app read old reports.
 */
const statsSchema = z.object({
	merged: z.number(),
	opened: z.number(),
	reviewed: z.number(),
	commits: z.number(),
	resolved: z.number(),
	worked: z.number(),
	emailsSent: z.number(),
	meetings: z.number(),
	meetingMinutes: z.number(),
	focusMinutes: z.number(),
	todayDone: z.number(),
}) satisfies z.ZodType<PeriodStats>;

const snapshotSchema = z.object({
	version: z.literal(1),
	/** "Week of 14 December 2026". */
	title: z.string(),
	from: z.iso.datetime(),
	to: z.iso.datetime(),
	/** Activity up to this moment is included. */
	coveredUntil: z.iso.datetime(),
	stats: statsSchema,
	highlights: z.array(z.string()),
	/** Still open when it was saved (only for a week still running). */
	open: z.array(z.string()),
	blockers: z.array(z.string()),
	days: z.array(
		z.object({
			key: z.string(),
			label: z.string(),
			value: z.number(),
			partial: z.boolean().optional(),
		}),
	) satisfies z.ZodType<Bar[]>,
	projects: z.array(
		z.object({
			name: z.string(),
			count: z.number(),
			sources: z.array(z.string()),
		}),
	) satisfies z.ZodType<ReviewProject[]>,
	/** The AI weekly summary you had made for this week, if any. */
	ai: z
		.object({
			text: z.string(),
			providerId: z.string(),
			model: z.string(),
			createdAt: z.iso.datetime(),
			/** The week changed after it was written. */
			outdated: z.boolean(),
		})
		.nullable(),
	/** Integration ids that failed, so their work is missing. */
	missingSources: z.array(z.string()),
});

export type WeeklyReportSnapshot = z.infer<typeof snapshotSchema>;

export interface WeeklyReport {
	id: string;
	weekKey: string;
	createdAt: Date;
	snapshot: WeeklyReportSnapshot;
}

/** Pure: stored JSON → snapshot (null when it can't be read). */
export function parseSnapshot(json: string): WeeklyReportSnapshot | null {
	try {
		const parsed = snapshotSchema.safeParse(JSON.parse(json));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}

const longDate = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	month: "long",
	year: "numeric",
});

/** Pure: "Week of 14 December 2026". */
export function reportTitle(week: Week): string {
	return `Week of ${longDate.format(week.from)}`;
}

/** Pure: when the report of `week` is due (Friday at `time`, local). */
export function reportSlot(week: Week, time: string): Date {
	const minutes = minutesOfDay(time);
	const slot = new Date(week.from);
	slot.setDate(slot.getDate() + 4);
	slot.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
	return slot;
}

/**
 * Pure: the week whose report should exist by `now`: this week from Friday
 * at `time` on, last week before that. A week the app missed (closed on
 * Friday afternoon) is caught up later, but only the latest one.
 */
export function dueReportWeek(now: Date, time: string): Week {
	const week = weekOf(now);
	return now.getTime() >= reportSlot(week, time).getTime()
		? week
		: weekOf(now, 1);
}

/** Pure: the report as copyable text, in the format asked for. */
export function snapshotText(
	snapshot: WeeklyReportSnapshot,
	format: StandupFormat,
): string {
	return weeklyReport({
		title: snapshot.title,
		stats: snapshot.stats,
		done: { title: "Done", lines: snapshot.highlights },
		open: { title: "Still open", lines: snapshot.open },
		blockers: { title: "Blockers", lines: snapshot.blockers },
		format,
	});
}

/** Pure: a one-line summary (notification, list). */
export function snapshotSummary(snapshot: WeeklyReportSnapshot): string {
	const lines = statLines(snapshot.stats).slice(0, 3);
	return lines.length > 0 ? lines.join(", ") : "A quiet week.";
}
