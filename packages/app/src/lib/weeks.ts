import { localDayKey } from "./time";

/** A calendar week, Monday 00:00 to the next Monday 00:00 (local time). */
export interface Week {
	/** "YYYY-MM-DD" of its Monday. */
	key: string;
	from: Date;
	to: Date;
	/** "6 Jan" (its Monday). */
	label: string;
}

const shortDate = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	month: "short",
});

/** Pure: the Monday 00:00 of the week `date` is in. */
export function startOfWeek(date: Date): Date {
	const monday = new Date(date);
	monday.setHours(0, 0, 0, 0);
	monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
	return monday;
}

/** Pure: the week `weeksAgo` weeks before the one `now` is in (0 = this week). */
export function weekOf(now: Date, weeksAgo = 0): Week {
	const from = startOfWeek(now);
	from.setDate(from.getDate() - 7 * weeksAgo);
	const to = new Date(from);
	to.setDate(to.getDate() + 7);
	return {
		key: localDayKey(from.getTime()),
		from,
		to,
		label: shortDate.format(from),
	};
}

/** Pure: the last `count` weeks, oldest first, ending with this week. */
export function lastWeeks(now: Date, count: number): Week[] {
	return Array.from({ length: count }, (_, i) => weekOf(now, count - 1 - i));
}

/** Pure: the days of a week, Monday first. */
export function daysOf(week: Week): Date[] {
	return Array.from({ length: 7 }, (_, i) => {
		const day = new Date(week.from);
		day.setDate(day.getDate() + i);
		return day;
	});
}

/** Pure: which of `weeks` a moment falls in (undefined: none). */
export function weekIndexOf(
	weeks: readonly Week[],
	at: Date,
): number | undefined {
	const t = at.getTime();
	const index = weeks.findIndex(
		(w) => w.from.getTime() <= t && t < w.to.getTime(),
	);
	return index === -1 ? undefined : index;
}
