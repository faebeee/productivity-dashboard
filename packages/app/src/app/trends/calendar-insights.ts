import type { CalendarEvent } from "@dashboard/core/calendar-event";
import { workdayOn } from "#/features/today/briefing";
import { freeBlocks } from "#/features/today/free-time";
import type { Week } from "#/lib/weeks";
import { FOCUS_BLOCK_MINUTES } from "./period-stats";

/**
 * Pure: where your meeting time goes, from calendar events. Only meetings
 * that already happened count (what's still ahead may change), and only
 * timed ones (all-day events are reminders, not meetings).
 */

export interface Range {
	from: Date;
	to: Date;
	now: Date;
}

/** Timed events in the range that started by `now`, clipped to the range. */
function pastMeetings(events: readonly CalendarEvent[], range: Range) {
	const from = range.from.getTime();
	const to = Math.min(range.to.getTime(), range.now.getTime());
	const seen = new Set<string>();
	return events.flatMap((e) => {
		if (e.allDay) return [];
		const start = Math.max(Date.parse(e.start), from);
		const end = Math.min(Date.parse(e.end), to);
		// The same meeting on two calendars counts once.
		const key = `${e.title}|${e.start}|${e.end}`;
		if (end <= start || seen.has(key)) return [];
		seen.add(key);
		return [{ event: e, start, end }];
	});
}

/** Weekday rows Monday first (0 = Monday), hours 0–23. */
export type HourGrid = number[][];

export const emptyGrid = (): HourGrid =>
	Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));

const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

/**
 * Pure: meeting minutes per weekday and hour, averaged over the weeks of
 * the range (so 60 = that hour is booked every week).
 */
export function meetingHeatmap(
	events: readonly CalendarEvent[],
	range: Range,
	weeks: number,
): HourGrid {
	const grid = emptyGrid();
	for (const { start, end } of pastMeetings(events, range)) {
		// Walk the meeting hour by hour (local time).
		let t = start;
		while (t < end) {
			const at = new Date(t);
			const hourEnd = new Date(at);
			hourEnd.setMinutes(60, 0, 0);
			const until = Math.min(end, hourEnd.getTime());
			const row = grid[weekdayIndex(at)];
			if (row)
				row[at.getHours()] = (row[at.getHours()] ?? 0) + (until - t) / 60_000;
			t = until;
		}
	}
	const divisor = Math.max(1, weeks);
	return grid.map((row) => row.map((m) => Math.round(m / divisor)));
}

export interface RecurringMeeting {
	key: string;
	title: string;
	/** Average minutes per week over the range. */
	minutesPerWeek: number;
	occurrences: number;
	/** Other people in it, from the latest occurrence. */
	people: number;
}

const normalizeTitle = (title: string) => title.trim().toLowerCase();

/**
 * Pure: standing meetings and what they cost per week, biggest first.
 * Grouped by the calendar's recurring series; events without one count
 * when the same title comes back at least `minOccurrences` times.
 */
export function recurringMeetings(
	events: readonly CalendarEvent[],
	range: Range,
	weeks: number,
	minOccurrences = 3,
): RecurringMeeting[] {
	const groups = new Map<
		string,
		{
			title: string;
			minutes: number;
			count: number;
			latest: CalendarEvent;
			series: boolean;
		}
	>();
	for (const { event, start, end } of pastMeetings(events, range)) {
		const key = event.seriesId
			? `series:${event.seriesId}`
			: `title:${normalizeTitle(event.title)}`;
		const group = groups.get(key) ?? {
			title: event.title,
			minutes: 0,
			count: 0,
			latest: event,
			series: Boolean(event.seriesId),
		};
		group.minutes += (end - start) / 60_000;
		group.count++;
		if (Date.parse(event.start) >= Date.parse(group.latest.start)) {
			group.latest = event;
			group.title = event.title;
		}
		groups.set(key, group);
	}
	const divisor = Math.max(1, weeks);
	return [...groups.entries()]
		.filter(([, g]) => (g.series ? g.count >= 2 : g.count >= minOccurrences))
		.map(([key, g]) => ({
			key,
			title: g.title,
			minutesPerWeek: Math.round(g.minutes / divisor),
			occurrences: g.count,
			people: g.latest.attendees?.length ?? 0,
		}))
		.sort((a, b) => b.minutesPerWeek - a.minutesPerWeek);
}

export interface Person {
	email: string;
	name: string;
	/** Meeting minutes with them in the range. */
	minutes: number;
	meetings: number;
}

/**
 * Pure: who you spend meeting time with, most first. Large meetings
 * (more than `maxPeople` others, all-hands) are left out: they say little
 * about who you work with.
 */
export function meetingPeople(
	events: readonly CalendarEvent[],
	range: Range,
	maxPeople = 12,
): Person[] {
	const people = new Map<string, Person>();
	for (const { event, start, end } of pastMeetings(events, range)) {
		const others = event.attendees ?? [];
		if (others.length === 0 || others.length > maxPeople) continue;
		for (const a of others) {
			if (a.response === "declined") continue;
			const email = a.email.toLowerCase();
			const person = people.get(email) ?? {
				email,
				name: a.name?.trim() || email,
				minutes: 0,
				meetings: 0,
			};
			person.minutes += (end - start) / 60_000;
			person.meetings++;
			people.set(email, person);
		}
	}
	return [...people.values()]
		.map((p) => ({ ...p, minutes: Math.round(p.minutes) }))
		.sort((a, b) => b.minutes - a.minutes);
}

export interface WeekFragmentation {
	week: Week;
	/** Workday blocks of an hour or more without meetings. */
	focusBlocks: number;
	/** Their total length. */
	focusMinutes: number;
	/** The longest one. */
	longestMinutes: number;
	/** Free time in gaps shorter than an hour: hard to use for deep work. */
	scatteredMinutes: number;
	/** The week is still running. */
	partial: boolean;
}

/**
 * Pure: how broken up your workdays were, per week (Monday to Friday, up
 * to now). Total focus time hides it; four hours in half-hour gaps isn't
 * one four-hour block.
 */
export function fragmentation(
	events: readonly CalendarEvent[],
	weeks: readonly Week[],
	now: Date,
	workday: { start: number; end: number },
): WeekFragmentation[] {
	return weeks.map((week) => {
		const result: WeekFragmentation = {
			week,
			focusBlocks: 0,
			focusMinutes: 0,
			longestMinutes: 0,
			scatteredMinutes: 0,
			partial: week.to.getTime() > now.getTime(),
		};
		for (
			const day = new Date(week.from);
			day < week.to && day < now;
			day.setDate(day.getDate() + 1)
		) {
			if (day.getDay() === 0 || day.getDay() === 6) continue;
			const window = workdayOn(day, workday.start, workday.end);
			const end = new Date(Math.min(window.end.getTime(), now.getTime()));
			// Every gap of at least 15 minutes: shorter ones aren't usable at all.
			for (const block of freeBlocks(
				events,
				{ start: window.start, end },
				window.start,
				15,
			)) {
				if (block.minutes >= FOCUS_BLOCK_MINUTES) {
					result.focusBlocks++;
					result.focusMinutes += block.minutes;
					result.longestMinutes = Math.max(
						result.longestMinutes,
						block.minutes,
					);
				} else result.scatteredMinutes += block.minutes;
			}
		}
		return result;
	});
}
