import type { ActivityItem } from "@dashboard/core/insights";
import { describe, expect, it } from "vitest";
import { lastWeeks } from "#/lib/weeks";
import {
	commitHeatmap,
	commitTimes,
	outsideWorkday,
	trackedWeeks,
} from "./rhythm";

const from = new Date(2026, 11, 7);
const to = new Date(2026, 11, 14);
const commit = (sha: string, at: Date): ActivityItem =>
	({
		id: `github:commit:${sha}`,
		source: "github",
		kind: "commit",
		title: "",
		url: "",
		at: at.toISOString(),
	}) as ActivityItem;

describe("commitTimes", () => {
	it("merges pushed and local commits by hash, in the range", () => {
		const times = commitTimes(
			[
				commit("aaa111", new Date(2026, 11, 7, 10)),
				commit("bbb222", new Date(2026, 11, 8, 22)),
				commit("ccc333", new Date(2026, 11, 20, 10)),
			],
			[
				{ hash: "aaa111", at: new Date(2026, 11, 7, 9, 55) },
				{ hash: "ddd444", at: new Date(2026, 11, 12, 11) },
			],
			from,
			to,
		);
		expect(times.map((t) => t.getHours()).sort((a, b) => a - b)).toEqual([
			9, 11, 22,
		]);
		const grid = commitHeatmap(times);
		expect(grid[0]?.[9]).toBe(1);
		expect(grid[1]?.[22]).toBe(1);
		expect(grid[5]?.[11]).toBe(1);
		expect(outsideWorkday(times, { start: 9 * 60, end: 18 * 60 })).toBeCloseTo(
			2 / 3,
		);
	});
});

describe("trackedWeeks", () => {
	it("sums worked time per week, target only up to today", () => {
		const now = new Date(2026, 11, 16, 12);
		const weeks = lastWeeks(now, 2);
		const rows = trackedWeeks(
			[
				{ date: "2026-12-08", workedMinutes: 480, targetMinutes: 480 },
				{ date: "2026-12-16", workedMinutes: 200, targetMinutes: 480 },
				{ date: "2026-12-17", workedMinutes: 0, targetMinutes: 480 },
			],
			weeks,
			now,
		);
		expect(
			rows.map((r) => [r.workedMinutes, r.targetMinutes, r.partial]),
		).toEqual([
			[480, 480, false],
			[200, 480, true],
		]);
	});
});
