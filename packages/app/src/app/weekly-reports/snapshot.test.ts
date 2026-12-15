import { describe, expect, it } from "vitest";
import { weekOf } from "#/lib/weeks";
import {
	dueReportWeek,
	parseSnapshot,
	reportSlot,
	snapshotSummary,
	snapshotText,
	type WeeklyReportSnapshot,
} from "./snapshot";

/** Local time, like the app. 2026-12-14 is a Monday. */
const at = (day: number, hour: number, minute = 0) =>
	new Date(2026, 11, day, hour, minute);

const snapshot: WeeklyReportSnapshot = {
	version: 1,
	title: "Week of 14 December 2026",
	from: at(14, 0).toISOString(),
	to: at(21, 0).toISOString(),
	coveredUntil: at(18, 16).toISOString(),
	stats: {
		merged: 3,
		opened: 2,
		reviewed: 5,
		commits: 12,
		resolved: 1,
		worked: 4,
		emailsSent: 7,
		meetings: 4,
		meetingMinutes: 150,
		focusMinutes: 600,
		todayDone: 2,
	},
	highlights: ["Merged #42 Add reports"],
	open: ["Review the release notes"],
	blockers: [],
	days: [{ key: "2026-12-14", label: "Mon", value: 4 }],
	projects: [{ name: "dashboard", count: 9, sources: ["github"] }],
	ai: null,
	missingSources: [],
};

describe("dueReportWeek", () => {
	it("is last week until Friday at the report time, then this week", () => {
		const thisWeek = weekOf(at(14, 9)).key;
		const lastWeek = weekOf(at(14, 9), 1).key;
		expect(dueReportWeek(at(14, 9), "16:00").key).toBe(lastWeek);
		expect(dueReportWeek(at(18, 15, 59), "16:00").key).toBe(lastWeek);
		expect(dueReportWeek(at(18, 16), "16:00").key).toBe(thisWeek);
		expect(dueReportWeek(at(20, 23), "16:00").key).toBe(thisWeek);
	});

	it("puts the slot on Friday at the given time", () => {
		expect(reportSlot(weekOf(at(16, 12)), "15:30")).toEqual(at(18, 15, 30));
	});
});

describe("snapshot", () => {
	it("round-trips through JSON and rejects what it can't read", () => {
		expect(parseSnapshot(JSON.stringify(snapshot))).toEqual(snapshot);
		expect(parseSnapshot("{")).toBeNull();
		expect(
			parseSnapshot(JSON.stringify({ ...snapshot, version: 2 })),
		).toBeNull();
	});

	it("renders the report text from the stored sections", () => {
		const text = snapshotText(snapshot, "markdown");
		expect(text).toContain("### Week of 14 December 2026");
		expect(text).toContain("Merged #42 Add reports");
		expect(text).toContain("3 PRs merged");
		expect(text).toContain("Review the release notes");
		expect(text).not.toContain("Blockers");
	});

	it("sums up the week in one line", () => {
		expect(snapshotSummary(snapshot)).toBe(
			"3 PRs merged, 5 reviews, 1 issue resolved",
		);
		expect(
			snapshotSummary({
				...snapshot,
				stats: Object.fromEntries(
					Object.keys(snapshot.stats).map((k) => [k, 0]),
				) as WeeklyReportSnapshot["stats"],
			}),
		).toBe("A quiet week.");
	});
});
