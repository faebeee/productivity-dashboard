import { describe, expect, it } from "vitest";
import type { FlowPr, GivenReview } from "#/integrations/github/pr-flow";
import { lastWeeks } from "#/lib/weeks";
import {
	authorsYouReviewed,
	cycleBySize,
	flowSummary,
	formatHours,
	median,
	reviewersOfMine,
	sizePoints,
	weeklyCycle,
} from "./pr-stats";

const h = (hours: number) =>
	new Date(Date.UTC(2026, 11, 7) + hours * 3_600_000).toISOString();

const pr = (over: Partial<FlowPr>): FlowPr => ({
	repo: "acme/web",
	number: 1,
	title: "Change",
	url: "https://github.com/acme/web/pull/1",
	createdAt: h(0),
	mergedAt: h(10),
	firstReviewAt: h(2),
	reviewers: ["mia"],
	additions: 30,
	deletions: 10,
	...over,
});

const given = (
	author: string,
	created: number,
	reviewed: number,
): GivenReview => ({
	repo: "acme/api",
	number: 9,
	title: "Theirs",
	url: "",
	author,
	createdAt: h(created),
	reviewedAt: h(reviewed),
});

describe("median", () => {
	it("handles odd, even and empty lists", () => {
		expect(median([3, 1, 2])).toBe(2);
		expect(median([4, 1, 2, 3])).toBe(2.5);
		expect(median([])).toBeUndefined();
	});
});

describe("flowSummary", () => {
	it("gives medians of each stage and counts unreviewed merges", () => {
		const summary = flowSummary(
			[
				pr({}),
				pr({ number: 2, firstReviewAt: h(4), mergedAt: h(30) }),
				pr({ number: 3, firstReviewAt: null, reviewers: [], mergedAt: h(1) }),
			],
			[given("tom", 0, 3), given("mia", 0, 1)],
		);
		expect(summary).toEqual({
			merged: 3,
			toFirstReview: 3,
			reviewToMerge: 17,
			cycle: 10,
			unreviewed: 1,
			yourTurnaround: 2,
			reviewsGiven: 2,
		});
	});
});

describe("weeklyCycle", () => {
	it("puts each PR in the week it merged", () => {
		const weeks = lastWeeks(new Date(2026, 11, 16), 2);
		const cycles = weeklyCycle([pr({}), pr({ mergedAt: h(24 * 8) })], weeks);
		expect(cycles).toEqual([10, 192]);
	});
});

describe("reviewers and authors", () => {
	it("count per PR, most first", () => {
		expect(
			reviewersOfMine([
				pr({ reviewers: ["mia", "tom"] }),
				pr({ reviewers: ["tom"] }),
			]),
		).toEqual([
			{ name: "tom", count: 2 },
			{ name: "mia", count: 1 },
		]);
		expect(authorsYouReviewed([given("sara", 0, 1)])).toEqual([
			{ name: "sara", count: 1 },
		]);
	});
});

describe("size", () => {
	it("buckets merged PRs by lines changed", () => {
		const buckets = cycleBySize([
			pr({ additions: 10, deletions: 5 }),
			pr({ additions: 600, deletions: 100, mergedAt: h(48) }),
			pr({ mergedAt: null }),
		]);
		expect(buckets.map((b) => b.count)).toEqual([1, 0, 0, 1, 0]);
		expect(buckets[3]?.medianCycle).toBe(48);
	});

	it("makes points of merged PRs only", () => {
		expect(sizePoints([pr({}), pr({ mergedAt: null })])).toEqual([
			expect.objectContaining({ lines: 40, hours: 10 }),
		]);
	});
});

describe("formatHours", () => {
	it("picks minutes, hours or days", () => {
		expect(formatHours(0.25)).toBe("15m");
		expect(formatHours(3.46)).toBe("3.5h");
		expect(formatHours(30)).toBe("30h");
		expect(formatHours(72)).toBe("3d");
		expect(formatHours(undefined)).toBe("–");
	});
});
