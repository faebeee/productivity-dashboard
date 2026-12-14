import type { ActivityItem } from "@dashboard/core/insights";
import { describe, expect, it } from "vitest";
import { lastWeeks } from "#/lib/weeks";
import { buildTrends, summarizeMetric } from "./build-trends";

const merged = (when: Date): ActivityItem => ({
	id: String(when.getTime()),
	source: "github",
	kind: "pr_merged",
	title: "x",
	url: "#",
	at: when.toISOString(),
});

describe("trends", () => {
	// Wednesday 21 Jan 2026: weeks of 5, 12 and 19 Jan
	const now = new Date(2026, 0, 21, 12);
	const trends = buildTrends(lastWeeks(now, 3), {
		now,
		activity: [
			merged(new Date(2026, 0, 6, 10)),
			merged(new Date(2026, 0, 13, 10)),
			merged(new Date(2026, 0, 14, 10)),
			merged(new Date(2026, 0, 15, 10)),
			merged(new Date(2026, 0, 20, 10)),
		],
		events: [],
		completed: [],
		workday: { start: 9 * 60, end: 17 * 60 },
	});

	it("counts per week and marks the running one", () => {
		expect(trends.map((t) => [t.stats.merged, t.partial])).toEqual([
			[1, false],
			[3, false],
			[1, true],
		]);
	});

	it("compares the last complete week with the ones before", () => {
		expect(summarizeMetric(trends, (s) => s.merged)).toEqual({
			last: 3,
			average: 1,
			change: 2,
		});
		expect(summarizeMetric(trends.slice(0, 1), (s) => s.merged)).toEqual({
			last: 1,
			average: undefined,
			change: undefined,
		});
	});
});
