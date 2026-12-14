import type { ActivityItem, ActivityKind } from "@dashboard/core/insights";
import { describe, expect, it } from "vitest";
import type { PeriodStats } from "../trends/period-stats";
import { dayBars, statLines, weeklyReport, weekRange } from "./build-week";

const activity = (kind: ActivityKind, at: Date): ActivityItem => ({
	id: `${kind}${at.getTime()}`,
	source: "github",
	kind,
	title: kind,
	url: "#",
	at: at.toISOString(),
});
const stats = (extra: Partial<PeriodStats>): PeriodStats => ({
	merged: 0,
	opened: 0,
	reviewed: 0,
	commits: 0,
	resolved: 0,
	worked: 0,
	emailsSent: 0,
	meetings: 0,
	meetingMinutes: 0,
	focusMinutes: 0,
	todayDone: 0,
	...extra,
});

describe("weekly review", () => {
	// Wednesday 7 Jan 2026
	const now = new Date(2026, 0, 7, 15);

	it("picks this or last week", () => {
		expect(weekRange("this_week", now).week.from).toEqual(new Date(2026, 0, 5));
		const last = weekRange("last_week", now);
		expect(last.week.from).toEqual(new Date(2025, 11, 29));
		expect(last.running).toBe(false);
	});

	it("counts output per day up to today, skipping meetings and empty weekends", () => {
		const { week } = weekRange("this_week", now);
		const bars = dayBars(
			[
				activity("commit", new Date(2026, 0, 5, 10)),
				activity("pr_merged", new Date(2026, 0, 5, 11)),
				activity("meeting", new Date(2026, 0, 6, 10)),
				activity("commit", new Date(2026, 0, 7, 9)),
			],
			week,
			now,
		);
		expect(bars.map((b) => [b.value, Boolean(b.partial)])).toEqual([
			[2, false],
			[0, false],
			[1, true],
		]);

		const { week: lastWeek } = weekRange("last_week", now);
		const weekend = dayBars(
			[activity("commit", new Date(2026, 0, 3, 10))],
			lastWeek,
			now,
		);
		expect(weekend).toHaveLength(6); // Mon–Fri plus Saturday
	});

	it("writes the report with numbers, leaving out empty sections", () => {
		const text = weeklyReport({
			title: "Week of 5 January",
			stats: stats({ merged: 2, meetings: 3, meetingMinutes: 150 }),
			done: { title: "Done", lines: ["Merged: Fix checkout"] },
			open: { title: "Today", lines: [] },
			blockers: { title: "Blockers", lines: ["Waiting for review: API"] },
			format: "markdown",
		});
		expect(text).toBe(
			[
				"### Week of 5 January",
				"",
				"**Highlights**",
				"- Merged: Fix checkout",
				"",
				"**In numbers**",
				"- 2 PRs merged",
				"- 3 meetings (2h 30m)",
				"",
				"**Blockers**",
				"- Waiting for review: API",
			].join("\n"),
		);
		expect(statLines(stats({}))).toEqual([]);
	});
});
