import { describe, expect, it } from "vitest";
import { buildWeek, dayChunks, workedDays } from "./service";
import { formatDifference } from "./week-days";

describe("workedDays", () => {
	it("sums worked and target time per day, by date", () => {
		expect(
			workedDays([
				{ date: "2026-12-08", duration: "PT4H", type: "WORKING_TIME" },
				{ date: "2026-12-07", duration: "PT8H", type: "TARGET" },
				{ date: "2026-12-08", duration: "PT3H30M", type: "WORKING_TIME" },
				{ date: "2026-12-08", duration: "PT8H", type: "TARGET" },
				{ date: "2026-12-08", duration: "PT1H", type: "OTHER" },
			]),
		).toEqual([
			{ date: "2026-12-07", workedMinutes: 0, targetMinutes: 480 },
			{ date: "2026-12-08", workedMinutes: 450, targetMinutes: 480 },
		]);
	});
});

describe("buildWeek", () => {
	const absence = (
		from: string,
		to: string,
		state = "APPROVED",
		length = 1,
	) => ({
		id: 1,
		userId: 7,
		absenceType: 3,
		from,
		to,
		state,
		workingDays: [{ date: from, length }],
	});

	it("lays out Monday to Sunday with absences and today's running time", () => {
		const week = buildWeek({
			monday: "2026-12-14",
			today: "2026-12-16",
			durations: [
				{ date: "2026-12-14", duration: "PT8H30M", type: "WORKING_TIME" },
				{ date: "2026-12-14", duration: "PT8H", type: "TARGET" },
				{ date: "2026-12-16", duration: "PT2H", type: "WORKING_TIME" },
				{ date: "2026-12-16", duration: "PT8H", type: "TARGET" },
				{ date: "2026-12-17", duration: "PT8H", type: "TARGET" },
			],
			absences: [
				absence("2026-12-15", "2026-12-15"),
				absence("2026-12-18", "2026-12-18", "REJECTED"),
			],
			typeName: () => "Vacation",
			todayWorked: 185,
		});
		expect(
			week.days.map((d) => [
				d.date,
				d.workedMinutes,
				d.absence,
				d.isToday,
				d.isFuture,
			]),
		).toEqual([
			["2026-12-14", 510, null, false, false],
			["2026-12-15", 0, "Vacation", false, false],
			["2026-12-16", 185, null, true, false],
			["2026-12-17", 0, null, false, true],
			["2026-12-18", 0, null, false, true],
			["2026-12-19", 0, null, false, true],
			["2026-12-20", 0, null, false, true],
		]);
		expect(week).toMatchObject({
			workedMinutes: 695,
			targetMinutes: 960,
			differenceMinutes: 30,
			current: true,
		});
	});

	it("marks half days off", () => {
		const week = buildWeek({
			monday: "2026-12-07",
			today: "2026-12-16",
			durations: [],
			absences: [absence("2026-12-09", "2026-12-09", "APPROVED", 0.5)],
			typeName: () => "Vacation",
		});
		expect(week.days[2]).toMatchObject({ absence: "Vacation", halfDay: true });
		expect(week.current).toBe(false);
	});
});

describe("formatDifference", () => {
	it("signs worked minus target", () => {
		expect(formatDifference(32)).toBe("+32m");
		expect(formatDifference(-65)).toBe("−1h 5m");
		expect(formatDifference(0.2)).toBe("±0");
	});
});

describe("dayChunks", () => {
	it("cuts a range into chunks", () => {
		expect(dayChunks({ from: "2026-12-01", to: "2026-12-10" }, 4)).toEqual([
			{ from: "2026-12-01", to: "2026-12-04" },
			{ from: "2026-12-05", to: "2026-12-08" },
			{ from: "2026-12-09", to: "2026-12-10" },
		]);
	});
});
