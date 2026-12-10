import { describe, expect, it } from "vitest";
import { formatCounter, workedSecondsNow } from "./widgets";

const status = (state: "working" | "break" | "off") => ({
	source: "crewmeister",
	state,
	workedMinutes: 90,
	targetMinutes: 480,
	balanceMinutes: 0,
	workingDay: true,
	url: "https://app.crewmeister.com",
});

describe("counter", () => {
	it("formats hours, minutes and seconds", () => {
		expect(formatCounter(0)).toBe("0:00:00");
		expect(formatCounter(8310.9)).toBe("2:18:30");
		expect(formatCounter(-5)).toBe("0:00:00");
	});

	it("keeps counting only while you work", () => {
		expect(workedSecondsNow(status("working"), 1_000, 31_000)).toBe(5430);
		expect(workedSecondsNow(status("break"), 1_000, 31_000)).toBe(5400);
		expect(workedSecondsNow(status("off"), 1_000, 31_000)).toBe(5400);
	});
});
