import type { NewTodayItem, TodayItem } from "@dashboard/core/today";
import { and, asc, desc, eq, gte, inArray, or } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import { todayItems } from "../db/schema";

export interface TodayRepository {
	/**
	 * Everything still open (unfinished items carry over to the next day)
	 * plus what you finished since `since` (start of today).
	 */
	list(contextIds: readonly string[], since: Date): Promise<TodayItem[]>;
	/** Items you ticked off since `since`, newest first (daily review). */
	completedSince(
		contextIds: readonly string[],
		since: Date,
	): Promise<TodayItem[]>;
	/** Each context has its own list. */
	add(contextId: string, item: NewTodayItem): Promise<TodayItem>;
	setDone(id: string, done: boolean): Promise<void>;
	/** Sets the time box (null clears it). */
	schedule(
		id: string,
		box: { at: Date; minutes: number } | null,
	): Promise<void>;
	delete(id: string): Promise<void>;
}

export function createDrizzleTodayRepository(db: AppDatabase): TodayRepository {
	const toItem = (row: typeof todayItems.$inferSelect): TodayItem => ({
		id: row.id,
		kind: row.kind,
		title: row.title,
		ref:
			row.kind === "item" && row.source && row.itemKind && row.itemId && row.url
				? {
						source: row.source,
						itemKind: row.itemKind,
						itemId: row.itemId,
						url: row.url,
						detailRef: row.detailRef ?? undefined,
						project: row.project ?? undefined,
					}
				: undefined,
		scheduledAt: row.scheduledAt ?? null,
		scheduledMinutes: row.scheduledMinutes ?? null,
		done: row.done,
		doneAt: row.doneAt,
		createdAt: row.createdAt,
	});

	return {
		async completedSince(contextIds, since) {
			const rows = await db
				.select()
				.from(todayItems)
				.where(
					and(
						inArray(todayItems.contextId, [...contextIds]),
						eq(todayItems.done, true),
						gte(todayItems.doneAt, since),
					),
				)
				.orderBy(desc(todayItems.doneAt))
				.all();
			return rows.map(toItem);
		},

		async list(contextIds, since) {
			const rows = await db
				.select()
				.from(todayItems)
				.where(
					and(
						inArray(todayItems.contextId, [...contextIds]),
						or(
							eq(todayItems.done, false),
							and(eq(todayItems.done, true), gte(todayItems.doneAt, since)),
						),
					),
				)
				.orderBy(asc(todayItems.createdAt))
				.all();
			return rows.map(toItem);
		},

		async add(contextId, { kind, title, ref }) {
			// Pinning the same item twice keeps one entry (and reopens it).
			if (ref) {
				const existing = await db
					.select()
					.from(todayItems)
					.where(
						and(
							eq(todayItems.contextId, contextId),
							eq(todayItems.itemId, ref.itemId),
						),
					)
					.get();
				if (existing) {
					await db
						.update(todayItems)
						.set({ done: false, doneAt: null })
						.where(eq(todayItems.id, existing.id))
						.run();
					return {
						id: existing.id,
						kind,
						title: existing.title,
						ref,
						scheduledAt: existing.scheduledAt ?? null,
						scheduledMinutes: existing.scheduledMinutes ?? null,
						done: false,
						doneAt: null,
						createdAt: existing.createdAt,
					};
				}
			}
			const item: TodayItem = {
				id: globalThis.crypto.randomUUID(),
				kind,
				title: title.trim(),
				ref,
				scheduledAt: null,
				scheduledMinutes: null,
				done: false,
				doneAt: null,
				createdAt: new Date(),
			};
			await db
				.insert(todayItems)
				.values({
					id: item.id,
					kind,
					title: item.title,
					source: ref?.source ?? null,
					itemKind: ref?.itemKind ?? null,
					itemId: ref?.itemId ?? null,
					url: ref?.url ?? null,
					detailRef: ref?.detailRef ?? null,
					project: ref?.project ?? null,
					contextId,
					done: false,
					doneAt: null,
					createdAt: item.createdAt,
				})
				.run();
			return item;
		},

		async setDone(id, done) {
			await db
				.update(todayItems)
				.set({ done, doneAt: done ? new Date() : null })
				.where(eq(todayItems.id, id))
				.run();
		},

		async schedule(id, box) {
			await db
				.update(todayItems)
				.set({
					scheduledAt: box?.at ?? null,
					scheduledMinutes: box?.minutes ?? null,
				})
				.where(eq(todayItems.id, id))
				.run();
		},

		async delete(id) {
			await db.delete(todayItems).where(eq(todayItems.id, id)).run();
		},
	};
}
