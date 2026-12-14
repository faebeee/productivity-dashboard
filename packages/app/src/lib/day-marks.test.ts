import { describe, expect, it } from "vitest";
import { legacyMarks } from "./day-marks";

describe("legacyMarks", () => {
	it("picks the marks of older versions and nothing else", () => {
		expect(
			legacyMarks([
				["wrapup.lastDay", "2026-01-07"],
				["digest.readAt@work", "1"],
				["timebox.reminded", "[]"],
				["briefing.lastDay", "2026-01-07"],
				["attention.notified@work", "[]"],
				["preferences", "{}"],
				["review.notes.2026-01-07", "x"],
			]).map(([key]) => key),
		).toEqual([
			"wrapup.lastDay",
			"digest.readAt@work",
			"timebox.reminded",
			"briefing.lastDay",
			"attention.notified@work",
		]);
	});
});
