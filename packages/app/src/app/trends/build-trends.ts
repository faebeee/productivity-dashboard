import type { Week } from "#/lib/weeks";
import {
	type PeriodInput,
	type PeriodStats,
	periodStats,
} from "./period-stats";

export interface WeekTrend {
	week: Week;
	stats: PeriodStats;
	/** This week: still running, so its numbers are "so far". */
	partial: boolean;
}

/** Pure: the numbers of each week, oldest first. */
export function buildTrends(
	weeks: readonly Week[],
	input: Omit<PeriodInput, "from" | "to">,
): WeekTrend[] {
	return weeks.map((week) => ({
		week,
		stats: periodStats({ ...input, from: week.from, to: week.to }),
		partial: week.to.getTime() > input.now.getTime(),
	}));
}

export interface MetricSummary {
	/** The last complete week (undefined: none yet). */
	last: number | undefined;
	/** Average of the complete weeks before it (undefined: none). */
	average: number | undefined;
	/** last − average, as a share of the average (undefined: no base). */
	change: number | undefined;
}

/**
 * Pure: how the last complete week compares with the ones before. The
 * running week is left out: half a week always looks like a drop.
 */
export function summarizeMetric(
	trends: readonly WeekTrend[],
	value: (stats: PeriodStats) => number,
): MetricSummary {
	const complete = trends.filter((t) => !t.partial).map((t) => value(t.stats));
	const last = complete.at(-1);
	const before = complete.slice(0, -1);
	const average =
		before.length > 0
			? before.reduce((sum, v) => sum + v, 0) / before.length
			: undefined;
	const change =
		last !== undefined && average !== undefined && average > 0
			? (last - average) / average
			: undefined;
	return { last, average, change };
}
