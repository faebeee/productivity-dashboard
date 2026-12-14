import type { ClockStatus } from "@dashboard/core/time-tracking";
import type { TodayItem } from "@dashboard/core/today";
import { describe, expect, it } from "vitest";
import { workdayOn } from "./briefing";
import { isWrapUpTime, shouldRemindWrapUp, wrapUpSummary } from "./wrap-up";

const at = (h: number, m = 0) => new Date(2026, 0, 7, h, m);
const workday = workdayOn(at(0), 9 * 60, 18 * 60);
const TODAY = "2026-01-07";

describe("isWrapUpTime", () => {
	it("opens 30 minutes before the workday ends", () => {
		expect(isWrapUpTime(at(17, 29), workday, null)).toBe(false);
		expect(isWrapUpTime(at(17, 30), workday, null)).toBe(true);
		expect(isWrapUpTime(at(22), workday, "2026-01-06")).toBe(true);
	});

	it("closes once you wrapped up today", () => {
		expect(isWrapUpTime(at(18), workday, TODAY)).toBe(false);
	});
});

describe("shouldRemindWrapUp", () => {
	const none = { wrapped: null, reminded: null };
	it("reminds once, from the end of the workday, for three hours", () => {
		expect(shouldRemindWrapUp(at(17, 59), workday, none)).toBe(false);
		expect(shouldRemindWrapUp(at(18), workday, none)).toBe(true);
		expect(shouldRemindWrapUp(at(21, 1), workday, none)).toBe(false);
		expect(
			shouldRemindWrapUp(at(18, 5), workday, { ...none, reminded: TODAY }),
		).toBe(false);
		expect(
			shouldRemindWrapUp(at(18, 5), workday, { ...none, wrapped: TODAY }),
		).toBe(false);
	});
});

describe("wrapUpSummary", () => {
	const item = (done: boolean): TodayItem => ({
		id: String(Math.random()),
		kind: "note",
		title: "x",
		scheduledAt: null,
		scheduledMinutes: null,
		done,
		doneAt: done ? at(12) : null,
		createdAt: at(8),
	});
	const clock = { state: "working" } as ClockStatus;

	it("counts done and open items and mentions the clock", () => {
		expect(
			wrapUpSummary({
				list: [item(true), item(false), item(false)],
				clock: [clock],
			}),
		).toBe(
			"1 item done · 2 still open: keep, finish or drop them · you're still clocked in",
		);
		expect(wrapUpSummary({ list: [], clock: [] })).toBe("Your list is clear");
	});
});
