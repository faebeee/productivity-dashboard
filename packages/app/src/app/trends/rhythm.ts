import type { ActivityItem } from "@dashboard/core/insights";
import type { WorkedDay } from "#/integrations/crewmeister/service";
import { localDayKey } from "#/lib/time";
import { type Week, weekIndexOf } from "#/lib/weeks";
import { emptyGrid, type HourGrid } from "./calendar-insights";

/** Pure: your working rhythm: when you commit, and tracked time per week. */

/** The commit hash in a GitHub commit activity id (`github:commit:<sha>`). */
const shaOf = (a: ActivityItem) => a.id.split(":").at(-1) ?? a.id;

/**
 * Pure: your commits by weekday and hour: the ones pushed to GitHub plus
 * the ones in your local repositories (each commit once, by its hash).
 */
export function commitTimes(
	activity: readonly ActivityItem[],
	local: readonly { hash: string; at: Date }[],
	from: Date,
	to: Date,
): Date[] {
	const byHash = new Map<string, Date>();
	for (const c of local) byHash.set(c.hash, c.at);
	for (const a of activity) {
		if (a.kind !== "commit") continue;
		const sha = shaOf(a);
		// Local hashes are full, GitHub's too; a short one would still match by prefix.
		const known = [...byHash.keys()].some(
			(h) => h.startsWith(sha) || sha.startsWith(h),
		);
		if (!known) byHash.set(sha, new Date(a.at));
	}
	return [...byHash.values()].filter(
		(d) => d.getTime() >= from.getTime() && d.getTime() < to.getTime(),
	);
}

/** Pure: how many commits per weekday (Monday first) and hour. */
export function commitHeatmap(times: readonly Date[]): HourGrid {
	const grid = emptyGrid();
	for (const t of times) {
		const row = grid[(t.getDay() + 6) % 7];
		if (row) row[t.getHours()] = (row[t.getHours()] ?? 0) + 1;
	}
	return grid;
}

/** Pure: the share of commits outside your workday or on weekends, 0–1. */
export function outsideWorkday(
	times: readonly Date[],
	workday: { start: number; end: number },
): number | undefined {
	if (times.length === 0) return undefined;
	const outside = times.filter((t) => {
		const weekday = t.getDay();
		const minutes = t.getHours() * 60 + t.getMinutes();
		return (
			weekday === 0 ||
			weekday === 6 ||
			minutes < workday.start ||
			minutes >= workday.end
		);
	}).length;
	return outside / times.length;
}

export interface TrackedWeek {
	week: Week;
	workedMinutes: number;
	targetMinutes: number;
	partial: boolean;
}

/** Pure: tracked worked and target time per week. */
export function trackedWeeks(
	days: readonly WorkedDay[],
	weeks: readonly Week[],
	now: Date,
): TrackedWeek[] {
	const rows = weeks.map((week) => ({
		week,
		workedMinutes: 0,
		targetMinutes: 0,
		partial: week.to.getTime() > now.getTime(),
	}));
	const today = localDayKey(now.getTime());
	for (const d of days) {
		const row = rows[weekIndexOf(weeks, new Date(`${d.date}T12:00:00`)) ?? -1];
		if (!row) continue;
		row.workedMinutes += d.workedMinutes;
		// The target of days still ahead isn't due yet.
		if (d.date <= today) row.targetMinutes += d.targetMinutes;
	}
	return rows;
}
