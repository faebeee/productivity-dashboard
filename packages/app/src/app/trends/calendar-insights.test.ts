import type { CalendarEvent } from "@dashboard/core/calendar-event";
import { describe, expect, it } from "vitest";
import { lastWeeks } from "#/lib/weeks";
import {
	fragmentation,
	meetingHeatmap,
	meetingPeople,
	recurringMeetings,
} from "./calendar-insights";

// Monday 7 Dec 2026 – Sunday 13 Dec, local time.
const at = (day: number, hour: number, minute = 0) =>
	new Date(2026, 11, day, hour, minute).toISOString();

let n = 0;
const event = (
	day: number,
	from: number,
	to: number,
	extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
	id: `e${n++}`,
	source: "google-calendar",
	title: "Sync",
	url: "",
	start: at(day, Math.floor(from), (from % 1) * 60),
	end: at(day, Math.floor(to), (to % 1) * 60),
	allDay: false,
	isOrganizer: false,
	...extra,
});

const range = {
	from: new Date(2026, 11, 7),
	to: new Date(2026, 11, 14),
	now: new Date(2026, 11, 14),
};

describe("meetingHeatmap", () => {
	it("spreads meetings over the hours they cover, per weekday", () => {
		const grid = meetingHeatmap(
			[event(7, 9.5, 11), event(9, 14, 14.5)],
			range,
			1,
		);
		expect(grid[0]?.[9]).toBe(30);
		expect(grid[0]?.[10]).toBe(60);
		expect(grid[2]?.[14]).toBe(30);
		expect(grid.flat().reduce((a, b) => a + b, 0)).toBe(120);
	});

	it("leaves out all-day events, future meetings and duplicates", () => {
		const grid = meetingHeatmap(
			[
				event(7, 0, 23, { allDay: true }),
				event(8, 9, 10),
				event(8, 9, 10, { id: "copy", source: "outlook-calendar" }),
				event(11, 15, 16),
			],
			{ ...range, now: new Date(2026, 11, 10) },
			1,
		);
		expect(grid.flat().reduce((a, b) => a + b, 0)).toBe(60);
	});
});

describe("recurringMeetings", () => {
	it("groups by series, else by repeated title, cost per week", () => {
		const events = [
			event(7, 9, 9.25, { seriesId: "s1", title: "Standup" }),
			event(8, 9, 9.25, { seriesId: "s1", title: "Standup (moved)" }),
			event(9, 9, 9.25, { seriesId: "s1", title: "Standup" }),
			event(7, 14, 15, { title: "1:1 Mia" }),
			event(10, 14, 15, { title: "1:1 mia " }),
			event(11, 14, 15, { title: "1:1 Mia" }),
			event(8, 16, 17, { title: "Once" }),
		];
		const result = recurringMeetings(events, range, 1);
		expect(
			result.map((r) => [r.title, r.minutesPerWeek, r.occurrences]),
		).toEqual([
			["1:1 Mia", 180, 3],
			["Standup", 45, 3],
		]);
	});
});

describe("meetingPeople", () => {
	it("sums time with each person, skipping declines and big meetings", () => {
		const mia = { email: "Mia@acme.io", name: "Mia" };
		const crowd = Array.from({ length: 20 }, (_, i) => ({
			email: `p${i}@acme.io`,
		}));
		const people = meetingPeople(
			[
				event(7, 9, 10, { attendees: [mia, { email: "tom@acme.io" }] }),
				event(8, 9, 9.5, { attendees: [{ ...mia, email: "mia@acme.io" }] }),
				event(9, 9, 10, {
					attendees: [{ email: "tom@acme.io", response: "declined" }],
				}),
				event(10, 9, 10, { attendees: [mia, ...crowd] }),
			],
			range,
		);
		expect(people.map((p) => [p.name, p.minutes, p.meetings])).toEqual([
			["Mia", 90, 2],
			["tom@acme.io", 60, 1],
		]);
	});
});

describe("fragmentation", () => {
	it("counts 1h+ blocks and the free time in shorter gaps", () => {
		const weeks = lastWeeks(new Date(2026, 11, 13, 20), 1);
		// Monday 9–17: meetings 10–10:30 and 11–12 → free 9–10, 10:30–11, 12–17.
		const [week] = fragmentation(
			[
				event(7, 10, 10.5),
				event(7, 11, 12),
				event(8, 9, 17),
				event(9, 9, 17),
				event(10, 9, 17),
				event(11, 9, 17),
			],
			weeks,
			new Date(2026, 11, 13, 20),
			{ start: 9 * 60, end: 17 * 60 },
		);
		expect(week).toMatchObject({
			focusBlocks: 2,
			focusMinutes: 360,
			longestMinutes: 300,
			scatteredMinutes: 30,
			partial: true,
		});
	});
});
