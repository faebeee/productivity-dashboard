/** An entry on your personal list for the day. */
export interface TodayItem {
	id: string;
	kind: "note" | "item";
	title: string;
	/** Pinned items: what was pinned and how to open it again. */
	ref?: {
		source: string;
		/** ItemKind of the original row (pull_request, issue, email…). */
		itemKind: string;
		itemId: string;
		url: string;
		detailRef?: string;
		/** Repository or project of the pinned item. */
		project?: string;
	};
	/**
	 * Time box: when you plan to work on it and for how long. Only counts on
	 * the day it's set for (see `timeBoxOn`); unfinished items carry over
	 * without it.
	 */
	scheduledAt: Date | null;
	scheduledMinutes: number | null;
	done: boolean;
	doneAt: Date | null;
	createdAt: Date;
}

/** A planned slot for an item on your list. */
export interface TimeBox {
	start: Date;
	end: Date;
	minutes: number;
}

/** Pure: the item's time box if it's set for the day of `day`, else null. */
export function timeBoxOn(item: TodayItem, day: Date): TimeBox | null {
	const { scheduledAt, scheduledMinutes } = item;
	if (!scheduledAt || !scheduledMinutes || scheduledMinutes <= 0) return null;
	const sameDay =
		scheduledAt.getFullYear() === day.getFullYear() &&
		scheduledAt.getMonth() === day.getMonth() &&
		scheduledAt.getDate() === day.getDate();
	if (!sameDay) return null;
	return {
		start: scheduledAt,
		end: new Date(scheduledAt.getTime() + scheduledMinutes * 60_000),
		minutes: scheduledMinutes,
	};
}

export type NewTodayItem = Pick<TodayItem, "kind" | "title" | "ref">;
