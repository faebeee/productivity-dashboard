import { describe, expect, it } from "vitest";
import { type TodayItem, timeBoxOn } from "./today";

const item = (
	scheduledAt: Date | null,
	scheduledMinutes: number | null,
): TodayItem => ({
	id: "a",
	kind: "note",
	title: "Write docs",
	scheduledAt,
	scheduledMinutes,
	done: false,
	doneAt: null,
	createdAt: new Date(2026, 0, 7, 8, 0),
});

describe("timeBoxOn", () => {
	const day = new Date(2026, 0, 7, 9, 0);

	it("returns the slot on its own day", () => {
		const box = timeBoxOn(item(new Date(2026, 0, 7, 14, 0), 90), day);
		expect(box?.minutes).toBe(90);
		expect(box?.end).toEqual(new Date(2026, 0, 7, 15, 30));
	});

	it("ignores yesterday's slot and unscheduled items", () => {
		expect(timeBoxOn(item(new Date(2026, 0, 6, 14, 0), 30), day)).toBeNull();
		expect(timeBoxOn(item(null, null), day)).toBeNull();
		expect(timeBoxOn(item(new Date(2026, 0, 7, 14, 0), 0), day)).toBeNull();
	});
});
