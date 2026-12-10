import { describe, expect, it } from "vitest";
import { summaryRange } from "./insights";

const NOW = new Date(2026, 0, 14, 15, 0); // Wednesday

describe("summaryRange", () => {
	it("covers since yesterday on a normal weekday", () => {
		expect(summaryRange("since_last_workday", NOW)).toMatchObject({
			from: new Date(2026, 0, 13),
			to: NOW,
			title: "Since yesterday",
		});
	});

	it("goes back to Friday on Mondays", () => {
		const monday = new Date(2026, 0, 12, 9);
		const range = summaryRange("since_last_workday", monday);
		expect(range.from).toEqual(new Date(2026, 0, 9));
		expect(range.title).toMatch(/^Since /);
	});

	it("covers today since midnight", () => {
		expect(summaryRange("today", NOW)).toMatchObject({
			from: new Date(2026, 0, 14),
			to: NOW,
			title: "Today",
		});
	});

	it("covers the last 24 hours", () => {
		expect(summaryRange("last_24_hours", NOW)).toMatchObject({
			from: new Date(2026, 0, 13, 15, 0),
			to: NOW,
		});
	});
});
