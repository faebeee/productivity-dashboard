import { type TimeBox, type TodayItem, timeBoxOn } from "@dashboard/core/today";
import type { TimeBlock } from "./free-time";

/** Lengths offered for a time box, in minutes. */
export const TIME_BOX_LENGTHS = [30, 60, 90, 120] as const;

/** Time boxes start on a quarter hour. */
const SLOT_MS = 15 * 60_000;

export interface TimeBoxChoice {
	/** The free block it falls into. */
	block: TimeBlock;
	start: Date;
	/** Lengths that fit into the block from `start`. */
	lengths: number[];
}

/**
 * Pure: where an item could go, one choice per free block (at most `limit`).
 * A block that already started is offered from the next quarter hour. Only
 * lengths that fit are offered; a block shorter than 30 minutes is skipped.
 */
export function timeBoxChoices(
	free: readonly TimeBlock[],
	now: Date,
	limit = 4,
): TimeBoxChoice[] {
	const choices: TimeBoxChoice[] = [];
	for (const block of free) {
		const from = Math.max(block.start.getTime(), now.getTime());
		const start = new Date(Math.ceil(from / SLOT_MS) * SLOT_MS);
		const room = (block.end.getTime() - start.getTime()) / 60_000;
		const lengths = TIME_BOX_LENGTHS.filter((m) => m <= room);
		if (lengths.length === 0) continue;
		choices.push({ block, start, lengths });
		if (choices.length === limit) break;
	}
	return choices;
}

export interface ScheduledItem {
	item: TodayItem;
	box: TimeBox;
}

/** Pure: today's open items with a time box, earliest first. */
export function scheduledToday(
	items: readonly TodayItem[],
	now: Date,
): ScheduledItem[] {
	return items
		.flatMap((item) => {
			const box = item.done ? null : timeBoxOn(item, now);
			return box ? [{ item, box }] : [];
		})
		.sort((a, b) => a.box.start.getTime() - b.box.start.getTime());
}

/** A reminder this early or late still goes out. */
const REMIND_BEFORE_MS = 60_000;
const REMIND_AFTER_MS = 10 * 60_000;

/** Remembered per item *and* start, so moving a time box reminds again. */
export const timeBoxReminderKey = ({ item, box }: ScheduledItem) =>
	`${item.id}@${box.start.getTime()}`;

/**
 * Pure: time boxes that start about now and weren't reminded of yet. A box
 * that started more than 10 minutes ago (the app was closed) stays quiet.
 */
export function dueTimeBoxes(
	items: readonly TodayItem[],
	now: Date,
	reminded: ReadonlySet<string>,
): ScheduledItem[] {
	const t = now.getTime();
	return scheduledToday(items, now).filter(
		(entry) =>
			entry.box.start.getTime() - REMIND_BEFORE_MS <= t &&
			t <= entry.box.start.getTime() + REMIND_AFTER_MS &&
			!reminded.has(timeBoxReminderKey(entry)),
	);
}
