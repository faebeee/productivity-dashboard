import { describe, expect, it } from "vitest";
import { parseCapture } from "./capture";

const now = new Date(2026, 0, 7, 9, 12);
const at = (h: number, m = 0) => new Date(2026, 0, 7, h, m);

describe("parseCapture", () => {
	it("keeps plain text", () => {
		expect(parseCapture("  Call the bank ", now)).toEqual({
			title: "Call the bank",
			box: null,
		});
		expect(parseCapture("Email bob@example.com", now).box).toBeNull();
	});

	it("reads a time and an optional length", () => {
		expect(parseCapture("Write docs @14:30", now)).toEqual({
			title: "Write docs",
			box: { at: at(14, 30), minutes: 30 },
		});
		expect(parseCapture("Write docs @9 45m", now).box).toEqual({
			at: at(9),
			minutes: 45,
		});
		expect(parseCapture("Deep work @13 for 1h30", now).box?.minutes).toBe(90);
		expect(parseCapture("Deep work @13 2h", now).box?.minutes).toBe(120);
	});

	it("ignores impossible times and a bare time", () => {
		expect(parseCapture("Fix @25:00", now)).toEqual({
			title: "Fix @25:00",
			box: null,
		});
		expect(parseCapture("@14:00", now).box).toBeNull();
	});
});
