import type { CalendarEvent } from "@dashboard/core/calendar-event";
import type { ActivityItem, ActivityKind } from "@dashboard/core/insights";
import type { TodayItem } from "@dashboard/core/today";
import { describe, expect, it } from "vitest";
import { activityCapped, periodStats } from "./period-stats";

// Mon 5 Jan 2026 … Sun 11 Jan
const at = (day: number, h: number, m = 0) => new Date(2026, 0, day, h, m);
const activity = (
	kind: ActivityKind,
	when: Date,
	source = "github",
): ActivityItem => ({
	id: `${kind}-${when.getTime()}-${Math.random()}`,
	source,
	kind,
	title: kind,
	url: "#",
	at: when.toISOString(),
});
const event = (start: Date, end: Date, allDay = false): CalendarEvent => ({
	id: String(start.getTime()),
	source: "google-calendar",
	title: "meeting",
	url: "#",
	start: start.toISOString(),
	end: end.toISOString(),
	allDay,
	isOrganizer: false,
});
const done = (when: Date): TodayItem => ({
	id: String(when.getTime()),
	kind: "note",
	title: "x",
	scheduledAt: null,
	scheduledMinutes: null,
	done: true,
	doneAt: when,
	createdAt: when,
});

describe("periodStats", () => {
	const base = {
		from: at(5, 0),
		to: at(12, 0),
		workday: { start: 9 * 60, end: 17 * 60 },
	};

	it("counts activity, meetings and finished items inside the period", () => {
		const stats = periodStats({
			...base,
			now: at(12, 0),
			activity: [
				activity("pr_merged", at(5, 10)),
				activity("pr_merged", at(4, 10)), // the week before
				activity("pr_reviewed", at(6, 11)),
				activity("commit", at(6, 12)),
				activity("email_sent", at(7, 9)),
				activity("meeting", at(7, 10)), // from the calendar instead
			],
			events: [
				event(at(5, 10), at(5, 11)),
				event(at(6, 14), at(6, 14, 30)),
				event(at(7, 0), at(8, 0), true),
			],
			completed: [done(at(5, 16)), done(at(4, 16))],
		});
		expect(stats).toMatchObject({
			merged: 1,
			reviewed: 1,
			commits: 1,
			emailsSent: 1,
			meetings: 2,
			meetingMinutes: 90,
			todayDone: 1,
		});
		// 5 workdays × 8h, minus Mon 10–11 (leaves 9–10 and 11–17) and Tue
		// 14–14:30 (leaves 9–14 and 14:30–17): blocks under 1h don't count.
		expect(stats.focusMinutes).toBe(5 * 480 - 60 - 30);
	});

	it("doesn't count time or meetings still ahead", () => {
		const stats = periodStats({
			...base,
			now: at(5, 13),
			activity: [],
			events: [event(at(5, 10), at(5, 11)), event(at(6, 10), at(6, 11))],
			completed: [],
		});
		expect(stats.meetings).toBe(1);
		expect(stats.meetingMinutes).toBe(60);
		// Monday 9–10 and 11–13
		expect(stats.focusMinutes).toBe(60 + 120);
	});
});

describe("activityCapped", () => {
	it("is true when one source returned all pages of one kind", () => {
		const many = Array.from({ length: 500 }, () =>
			activity("pr_reviewed", at(5, 10)),
		);
		expect(activityCapped(many)).toBe(true);
		expect(activityCapped(many.slice(1))).toBe(false);
		const mail = Array.from({ length: 500 }, () =>
			activity("email_sent", at(5, 10)),
		);
		expect(activityCapped(mail)).toBe(false);
	});
});
