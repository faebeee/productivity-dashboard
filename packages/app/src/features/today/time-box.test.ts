import type { TodayItem } from "@dashboard/core/today";
import { describe, expect, it } from "vitest";
import { buildBriefing, workdayOn } from "./briefing";
import {
	dueTimeBoxes,
	scheduledToday,
	timeBoxChoices,
	timeBoxReminderKey,
} from "./time-box";

const at = (h: number, m = 0) => new Date(2026, 0, 7, h, m);
const block = (start: Date, end: Date) => ({
	start,
	end,
	minutes: (end.getTime() - start.getTime()) / 60_000,
});
const item = (
	id: string,
	scheduledAt: Date | null,
	scheduledMinutes: number | null,
	done = false,
): TodayItem => ({
	id,
	kind: "note",
	title: id,
	scheduledAt,
	scheduledMinutes,
	done,
	doneAt: done ? at(8) : null,
	createdAt: at(8),
});

describe("timeBoxChoices", () => {
	it("starts a running block at the next quarter hour, with lengths that fit", () => {
		const choices = timeBoxChoices(
			[
				block(at(9), at(10, 30)),
				block(at(11), at(11, 20)),
				block(at(14), at(18)),
			],
			at(9, 7),
		);
		expect(choices.map((c) => [c.start, c.lengths])).toEqual([
			[at(9, 15), [30, 60]],
			[at(14), [30, 60, 90, 120]],
		]);
	});

	it("offers at most `limit` blocks", () => {
		const blocks = [9, 11, 13, 15].map((h) => block(at(h), at(h + 1)));
		expect(timeBoxChoices(blocks, at(8), 2)).toHaveLength(2);
	});
});

describe("scheduled time boxes", () => {
	const items = [
		item("later", at(15), 60),
		item("first", at(10), 30),
		item("yesterday", new Date(2026, 0, 6, 10), 30),
		item("finished", at(11), 30, true),
		item("unplanned", null, null),
	];

	it("lists today's open time boxes in order", () => {
		expect(scheduledToday(items, at(9)).map((s) => s.item.id)).toEqual([
			"first",
			"later",
		]);
	});

	it("reminds at the start, once, and not long after", () => {
		expect(dueTimeBoxes(items, at(9, 58), new Set())).toEqual([]);
		const due = dueTimeBoxes(items, new Date(2026, 0, 7, 9, 59, 30), new Set());
		expect(due.map((s) => s.item.id)).toEqual(["first"]);
		const reminded = new Set(due.map(timeBoxReminderKey));
		expect(dueTimeBoxes(items, at(10, 5), reminded)).toEqual([]);
		expect(dueTimeBoxes(items, at(10, 11), new Set())).toEqual([]);
	});
});

describe("buildBriefing with time boxes", () => {
	it("doesn't count planned time as free", () => {
		const workday = workdayOn(at(0), 9 * 60, 12 * 60);
		const briefing = buildBriefing([], [], workday, at(9), [
			{ start: at(10), end: at(11), minutes: 60 },
		]);
		expect(briefing.free.map((b) => [b.start, b.end])).toEqual([
			[at(9), at(10)],
			[at(11), at(12)],
		]);
		expect(briefing.plannedMinutes).toBe(60);
	});
});
