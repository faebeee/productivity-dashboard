import type { CalendarEvent } from "@dashboard/core/calendar-event";
import type { ActivityItem, ActivityKind } from "@dashboard/core/insights";
import type { TodayItem } from "@dashboard/core/today";
import { workdayOn } from "#/features/today/briefing";
import { freeBlocks } from "#/features/today/free-time";
import { INSIGHTS_MAX_PAGES } from "#/integrations/shared/paginate";

/** Numbers for one period (a week): what you did and where your time went. */
export interface PeriodStats {
	merged: number;
	opened: number;
	reviewed: number;
	commits: number;
	resolved: number;
	worked: number;
	emailsSent: number;
	meetings: number;
	meetingMinutes: number;
	/** Workday time in blocks of an hour or more without meetings (Mon–Fri). */
	focusMinutes: number;
	/** Items of your Today list you ticked off. */
	todayDone: number;
}

export interface PeriodInput {
	activity: readonly ActivityItem[];
	events: readonly CalendarEvent[];
	completed: readonly TodayItem[];
	from: Date;
	to: Date;
	now: Date;
	/** Your workday, minutes after midnight. */
	workday: { start: number; end: number };
}

/** A free block at least this long counts as focus time. */
export const FOCUS_BLOCK_MINUTES = 60;

const COUNTED: Record<Exclude<ActivityKind, "meeting">, keyof PeriodStats> = {
	pr_merged: "merged",
	pr_opened: "opened",
	pr_reviewed: "reviewed",
	commit: "commits",
	issue_resolved: "resolved",
	issue_worked: "worked",
	email_sent: "emailsSent",
};

/**
 * Pure: the numbers for [from, to). Inputs may cover more than the period;
 * only what falls inside counts. Time still ahead (after `now`) isn't
 * counted as focus time. Meetings come from the calendars, not the activity,
 * because only events know their length.
 */
export function periodStats(input: PeriodInput): PeriodStats {
	const from = input.from.getTime();
	const to = input.to.getTime();
	const inside = (ms: number) => ms >= from && ms < to;
	const stats: PeriodStats = {
		merged: 0,
		opened: 0,
		reviewed: 0,
		commits: 0,
		resolved: 0,
		worked: 0,
		emailsSent: 0,
		meetings: 0,
		meetingMinutes: 0,
		focusMinutes: 0,
		todayDone: 0,
	};

	for (const a of input.activity) {
		if (a.kind === "meeting" || !inside(Date.parse(a.at))) continue;
		stats[COUNTED[a.kind]]++;
	}

	const meetings = input.events.filter(
		(e) =>
			!e.allDay &&
			Date.parse(e.start) < to &&
			Date.parse(e.end) > from &&
			// Past meetings only: what's still on the calendar didn't happen yet.
			Date.parse(e.start) <= input.now.getTime(),
	);
	stats.meetings = meetings.filter((e) => inside(Date.parse(e.start))).length;
	stats.meetingMinutes = Math.round(
		meetings.reduce((sum, e) => {
			const start = Math.max(Date.parse(e.start), from);
			const end = Math.min(Date.parse(e.end), to, input.now.getTime());
			return sum + Math.max(0, end - start) / 60_000;
		}, 0),
	);

	for (
		const day = new Date(input.from);
		day.getTime() < to && day.getTime() < input.now.getTime();
		day.setDate(day.getDate() + 1)
	) {
		const weekday = day.getDay();
		if (weekday === 0 || weekday === 6) continue;
		const window = workdayOn(day, input.workday.start, input.workday.end);
		const end = new Date(Math.min(window.end.getTime(), input.now.getTime()));
		stats.focusMinutes += freeBlocks(
			input.events,
			{ start: window.start, end },
			window.start,
			FOCUS_BLOCK_MINUTES,
		).reduce((sum, b) => sum + b.minutes, 0);
	}

	stats.todayDone = input.completed.filter(
		(t) => t.doneAt && inside(t.doneAt.getTime()),
	).length;
	return stats;
}

/**
 * Search results per source and kind are capped at this many (pages of
 * 100, see integrations/shared/paginate).
 */
export const ACTIVITY_PAGE_LIMIT = 100 * INSIGHTS_MAX_PAGES;

/**
 * Pure: whether some source hit its limit, so counts may be low. Commits
 * (GitHub keeps 300 events), meetings (from the calendars) and sent mail
 * (one short page, not shown in Trends) have limits of their own.
 */
export function activityCapped(activity: readonly ActivityItem[]): boolean {
	const counts = new Map<string, number>();
	for (const a of activity) {
		if (a.kind === "commit" || a.kind === "meeting" || a.kind === "email_sent")
			continue;
		const key = `${a.source}|${a.kind}`;
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	return [...counts.values()].some((n) => n >= ACTIVITY_PAGE_LIMIT);
}
