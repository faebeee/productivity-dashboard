import { describe, expect, it } from "vitest";
import type { CrewmeisterAbsence, CrewmeisterStamp } from "./api/schemas";
import {
	absenceRequestAttention,
	clockAttention,
	clockFromStamps,
	durationMinutes,
	isWorkingDay,
	latestBalanceMinutes,
	toClockStatus,
	vacationDaysLeft,
} from "./clock";
import { shiftDay, weekStart } from "./service";

const stamp = (
	id: number,
	stampType: string,
	time: string,
	stampStatus = "CLOSED",
): CrewmeisterStamp => ({
	id,
	userId: 1,
	crewId: 9,
	stampType,
	stampStatus,
	timestamp: `2026-12-10T${time}:00.000Z`,
	allocationDate: "2026-12-10",
});

const at = (time: string) => new Date(`2026-12-10T${time}:00.000Z`);

describe("durationMinutes", () => {
	it("reads ISO durations, signed either way", () => {
		expect(durationMinutes("PT8H30M")).toBe(510);
		expect(durationMinutes("PT10H18M51S")).toBeCloseTo(618.85);
		expect(durationMinutes("PT0S")).toBe(0);
		expect(durationMinutes("-PT1H")).toBe(-60);
		expect(durationMinutes("PT-1H-30M")).toBe(-90);
		expect(durationMinutes("P1DT2H")).toBe(1560);
	});
	it("rejects anything else", () => {
		for (const value of ["", "P", "PT", "8h", "PT8X"]) {
			expect(durationMinutes(value), value).toBeNull();
		}
	});
});

describe("clockFromStamps", () => {
	it("is working while a START_WORK stamp is open, counting until now", () => {
		const clock = clockFromStamps(
			[stamp(1, "START_WORK", "08:00", "OPEN")],
			at("10:30"),
		);
		expect(clock).toEqual({
			state: "working",
			since: "2026-12-10T08:00:00.000Z",
			workedMinutes: 150,
		});
	});

	it("leaves breaks out and knows when you're on one", () => {
		const clock = clockFromStamps(
			[
				stamp(2, "START_BREAK", "12:00", "OPEN"),
				stamp(1, "START_WORK", "08:00"),
			],
			at("12:20"),
		);
		expect(clock.state).toBe("break");
		expect(clock.since).toBe("2026-12-10T12:00:00.000Z");
		expect(clock.workedMinutes).toBe(240);
	});

	it("is off after clocking out, with the day's work counted", () => {
		const clock = clockFromStamps(
			[
				stamp(1, "START_WORK", "08:00"),
				stamp(2, "START_BREAK", "12:00"),
				stamp(3, "START_WORK", "12:30"),
				stamp(4, "STOP_WORK", "17:00", "OPEN"),
			],
			at("18:00"),
		);
		expect(clock).toEqual({ state: "off", workedMinutes: 8.5 * 60 });
	});

	it("is off with no stamps", () => {
		expect(clockFromStamps([], at("09:00"))).toEqual({
			state: "off",
			workedMinutes: 0,
		});
	});
});

describe("day facts", () => {
	it("takes the newest balance up to today", () => {
		expect(
			latestBalanceMinutes(
				[
					{ date: "2026-12-08", balance: "PT20H" },
					{ date: "2026-12-09", balance: "PT20H53M40S" },
					{ date: "2026-12-11", balance: "PT1H" },
				],
				"2026-12-10",
			),
		).toBeCloseTo(1253.67);
		expect(latestBalanceMinutes([], "2026-12-10")).toBeNull();
	});

	it("counts half working days, else trusts the target", () => {
		const kind = (morning: string, afternoon: string) => [
			{ date: "2026-12-10", morning, afternoon },
		];
		expect(
			isWorkingDay(kind("WORKING_DAY", "WORKING_DAY"), "2026-12-10", 0),
		).toBe(true);
		expect(
			isWorkingDay(kind("PUBLIC_HOLIDAY", "WORKING_DAY"), "2026-12-10", 0),
		).toBe(true);
		expect(
			isWorkingDay(kind("PUBLIC_HOLIDAY", "PUBLIC_HOLIDAY"), "2026-12-10", 480),
		).toBe(false);
		expect(isWorkingDay([], "2026-12-10", 480)).toBe(true);
		expect(isWorkingDay([], "2026-12-10", null)).toBe(false);
	});

	it("combines it all into a status", () => {
		const status = toClockStatus({
			stamps: [stamp(1, "START_WORK", "08:00", "OPEN")],
			durations: [{ date: "2026-12-10", duration: "PT8H24M", type: "TARGET" }],
			balances: [{ date: "2026-12-09", balance: "-PT2H" }],
			dayKinds: [],
			day: "2026-12-10",
			now: at("09:00"),
		});
		expect(status).toMatchObject({
			source: "crewmeister",
			state: "working",
			workedMinutes: 60,
			targetMinutes: 504,
			balanceMinutes: -120,
			workingDay: true,
		});
	});

	it("trusts Crewmeister's total when the stamps show less", () => {
		const status = toClockStatus({
			stamps: [stamp(1, "START_WORK", "08:00")],
			durations: [
				{ date: "2026-12-10", duration: "PT7H", type: "WORKING_TIME" },
			],
			balances: [],
			dayKinds: [],
			day: "2026-12-10",
			now: at("18:00"),
		});
		expect(status).toMatchObject({ state: "off", workedMinutes: 420 });
	});

	it("moves days and finds Monday", () => {
		expect(shiftDay("2026-12-01", -1)).toBe("2026-11-30");
		expect(weekStart("2026-12-10")).toBe("2026-12-07");
		expect(weekStart("2026-12-07")).toBe("2026-12-07");
		expect(weekStart("2026-12-13")).toBe("2026-12-07");
	});
});

describe("clockAttention", () => {
	const workday = { start: 9 * 60, end: 18 * 60 };
	const local = (h: number, m = 0) => new Date(2026, 11, 10, h, m);
	const status = (over: object) => ({
		source: "crewmeister",
		state: "off" as const,
		workedMinutes: 0,
		targetMinutes: 480,
		balanceMinutes: 0,
		workingDay: true,
		url: "https://app.crewmeister.com",
		...over,
	});

	it("reminds you to clock in once the grace period passed", () => {
		expect(
			clockAttention(status({}), workday, local(9, 10), "2026-12-10"),
		).toEqual([]);
		const [item] = clockAttention(
			status({}),
			workday,
			local(9, 45),
			"2026-12-10",
		);
		expect(item).toMatchObject({
			id: "crewmeister:clock-in:2026-12-10",
			reason: "time_tracking",
			urgency: "now",
			label: "Workday started at 09:00",
		});
	});

	it("stays quiet on days off, after work and once you worked", () => {
		const late = local(10);
		expect(
			clockAttention(status({ workingDay: false }), workday, late, "d"),
		).toEqual([]);
		expect(
			clockAttention(status({ workedMinutes: 240 }), workday, late, "d"),
		).toEqual([]);
		expect(clockAttention(status({}), workday, local(18, 30), "d")).toEqual([]);
	});

	it("reminds you to clock out late or after a long day", () => {
		const working = status({ state: "working", workedMinutes: 500 });
		expect(clockAttention(working, workday, local(18, 30), "d")).toEqual([]);
		expect(
			clockAttention(working, workday, local(19, 5), "d")[0],
		).toMatchObject({
			id: "crewmeister:clock-out:d",
			title: "You're still clocked in",
			label: "8h 20m today",
		});
		expect(
			clockAttention(
				status({ state: "working", workedMinutes: 600 }),
				workday,
				local(15),
				"d",
			),
		).toHaveLength(1);
	});
});

describe("absences", () => {
	const absence = (over: Partial<CrewmeisterAbsence>): CrewmeisterAbsence => ({
		id: 1,
		userId: 2,
		absenceType: 5,
		from: "2026-12-21",
		to: "2026-12-23",
		state: "REQUESTED",
		workingDays: [
			{ date: "2026-12-21", length: 1 },
			{ date: "2026-12-22", length: 1 },
			{ date: "2026-12-23", length: 0.5 },
		],
		...over,
	});

	it("lists others' open requests, not yours or decided ones", () => {
		const items = absenceRequestAttention(
			[
				absence({}),
				absence({ id: 2, userId: 1 }),
				absence({ id: 3, state: "APPROVED" }),
			],
			1,
			() => "Vacation",
		);
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			id: "crewmeister:absence-request:1",
			reason: "absence_request",
			context: "2.5 days",
		});
		expect(items[0]?.title).toMatch(/^Vacation request: /);
	});

	it("reads a vacation balance whatever it's called, else nothing", () => {
		expect(vacationDaysLeft([{ remaining: 12.5 }])).toBe(12.5);
		expect(vacationDaysLeft([{ balance: "P3D" }])).toBe(3);
		expect(vacationDaysLeft([{ available: "7" }])).toBe(7);
		expect(vacationDaysLeft([{ somethingElse: 1 }])).toBeNull();
		expect(vacationDaysLeft([])).toBeNull();
	});
});
