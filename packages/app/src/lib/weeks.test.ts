import { describe, expect, it } from "vitest";
import { daysOf, lastWeeks, startOfWeek, weekIndexOf, weekOf } from "./weeks";

describe("weeks", () => {
	// Wednesday 7 Jan 2026
	const now = new Date(2026, 0, 7, 15, 30);

	it("starts weeks on Monday, also from a Sunday", () => {
		expect(startOfWeek(now)).toEqual(new Date(2026, 0, 5));
		expect(startOfWeek(new Date(2026, 0, 11, 23))).toEqual(
			new Date(2026, 0, 5),
		);
		expect(startOfWeek(new Date(2026, 0, 12))).toEqual(new Date(2026, 0, 12));
	});

	it("goes back whole weeks, across the year boundary", () => {
		const last = weekOf(now, 1);
		expect(last.key).toBe("2025-12-29");
		expect(last.to).toEqual(new Date(2026, 0, 5));
	});

	it("lists the last weeks oldest first and finds a moment's week", () => {
		const weeks = lastWeeks(now, 3);
		expect(weeks.map((w) => w.key)).toEqual([
			"2025-12-22",
			"2025-12-29",
			"2026-01-05",
		]);
		expect(weekIndexOf(weeks, new Date(2025, 11, 31))).toBe(1);
		expect(weekIndexOf(weeks, new Date(2025, 11, 1))).toBeUndefined();
		expect(daysOf(weekOf(now)).map((d) => d.getDate())).toEqual([
			5, 6, 7, 8, 9, 10, 11,
		]);
	});
});
