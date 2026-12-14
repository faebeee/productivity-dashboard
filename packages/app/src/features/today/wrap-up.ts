import type { ClockStatus } from "@dashboard/core/time-tracking";
import type { TodayItem } from "@dashboard/core/today";
import { localDayKey } from "#/lib/time";
import type { Workday } from "./briefing";

/** Day (YYYY-MM-DD) you last finished the wrap-up (see lib/day-marks). */
export const WRAP_UP_MARK = "wrapup.lastDay";
/** Day the end-of-day reminder was last sent. */
export const WRAP_UP_REMINDED_MARK = "wrapup.remindedDay";

/** The wrap-up is offered this long before your workday ends. */
export const WRAP_UP_LEAD_MINUTES = 30;

/**
 * Pure: whether to offer the wrap-up now. From shortly before your workday
 * ends until midnight, unless you already wrapped up today.
 */
export function isWrapUpTime(
	now: Date,
	workday: Workday,
	lastWrappedDay: string | null,
): boolean {
	if (lastWrappedDay === localDayKey(now.getTime())) return false;
	return now.getTime() >= workday.end.getTime() - WRAP_UP_LEAD_MINUTES * 60_000;
}

/**
 * Pure: whether to send the end-of-day reminder: once a day, at or after
 * the end of your workday (not before, the banner covers that), and not
 * when you already wrapped up.
 */
export function shouldRemindWrapUp(
	now: Date,
	workday: Workday,
	marks: { wrapped: string | null; reminded: string | null },
): boolean {
	const today = localDayKey(now.getTime());
	if (marks.wrapped === today || marks.reminded === today) return false;
	// Not hours later: opening the app at 23:00 shouldn't nag.
	const lateBy = now.getTime() - workday.end.getTime();
	return lateBy >= 0 && lateBy < 3 * 60 * 60_000;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Pure: one line for the end-of-day notification. */
export function wrapUpSummary(input: {
	list: readonly TodayItem[];
	clock: readonly ClockStatus[];
}): string {
	const open = input.list.filter((i) => !i.done).length;
	const done = input.list.filter((i) => i.done).length;
	const clockedIn = input.clock.some((c) => c.state !== "off");
	return [
		done > 0 ? `${plural(done, "item")} done` : undefined,
		open > 0
			? `${open} still open: keep, finish or drop them`
			: "Your list is clear",
		clockedIn ? "you're still clocked in" : undefined,
	]
		.filter(Boolean)
		.join(" · ");
}
