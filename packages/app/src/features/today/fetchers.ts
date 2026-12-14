import {
	type CalendarEvent,
	sortByStart,
} from "@dashboard/core/calendar-event";
import { unwrap } from "@dashboard/core/result";
import type { ClockStatus } from "@dashboard/core/time-tracking";
import type { NewTodayItem, TodayItem } from "@dashboard/core/today";
import type { WorkItem } from "@dashboard/core/work-item";
import {
	activeIntegrationIds,
	withIntegration,
} from "@dashboard/platform/integration-runner";
import {
	activeContext,
	viewedContextIds,
} from "@dashboard/platform/preferences";
import { getServices } from "@dashboard/platform/services";
import { integrationBackends } from "#/integrations/runtime-registry";
import { type Collected, collectFromSources } from "#/lib/collect-sources";
import { parseCapture } from "./capture";

const startOfToday = () => {
	const d = new Date();
	d.setHours(0, 0, 0, 0);
	return d;
};

/** Open items (they carry over) plus what you finished today. */
export async function fetchToday(): Promise<TodayItem[]> {
	return (await getServices()).today.list(viewedContextIds(), startOfToday());
}

/** Items you ticked off since `since` (daily review). */
export async function fetchCompletedSince(since: Date): Promise<TodayItem[]> {
	return (await getServices()).today.completedSince(viewedContextIds(), since);
}

export async function addToToday(item: NewTodayItem): Promise<TodayItem> {
	if (!item.title.trim()) throw new Error("Write something first.");
	return (await getServices()).today.add(activeContext().id, item);
}

export async function setTodayDone(id: string, done: boolean): Promise<void> {
	await (await getServices()).today.setDone(id, done);
}

/** A quick capture: a note, time-boxed when it ends in "@14:00 45m". */
export async function captureToToday(text: string): Promise<TodayItem> {
	const { title, box } = parseCapture(text, new Date());
	const item = await addToToday({ kind: "note", title });
	if (!box) return item;
	await scheduleTodayItem(item.id, box);
	return { ...item, scheduledAt: box.at, scheduledMinutes: box.minutes };
}

/** Plans an item into a time slot today (null clears it). */
export async function scheduleTodayItem(
	id: string,
	box: { at: Date; minutes: number } | null,
): Promise<void> {
	if (box && (box.minutes <= 0 || Number.isNaN(box.at.getTime())))
		throw new Error("Pick a time and a length.");
	await (await getServices()).today.schedule(id, box);
}

export async function removeFromToday(id: string): Promise<void> {
	await (await getServices()).today.delete(id);
}

/** Collected items plus how many sources were asked (0: nothing to show). */
export interface FromSources<T> extends Collected<T> {
	sourceCount: number;
}

/** Work in progress, from the sources that report it. */
export type InProgress = FromSources<WorkItem>;

/** What you're working on, from every source that knows (e.g. Jira), newest first. */
export async function fetchInProgress(): Promise<InProgress> {
	const connected = await activeIntegrationIds();
	const sources = integrationBackends.flatMap((backend) => {
		const getInProgressItems = backend.getInProgressItems;
		if (!getInProgressItems || !connected.has(backend.id)) return [];
		return {
			id: backend.id,
			fetch: async () =>
				unwrap(
					await withIntegration(backend, (ctx) => getInProgressItems(ctx)),
				),
		};
	});
	const { items, errors } = await collectFromSources(sources);
	return {
		items: items.sort(
			(a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
		),
		errors,
		sourceCount: sources.length,
	};
}

/** Whether you're clocked in, from every connected time tracker (e.g. Crewmeister). */
export async function fetchClockStatus(): Promise<FromSources<ClockStatus>> {
	const connected = await activeIntegrationIds();
	const now = new Date();
	const sources = integrationBackends.flatMap((backend) => {
		const getClockStatus = backend.getClockStatus;
		if (!getClockStatus || !connected.has(backend.id)) return [];
		return {
			id: backend.id,
			fetch: async () => [
				unwrap(
					await withIntegration(backend, (ctx) => getClockStatus(ctx, now)),
				),
			],
		};
	});
	const { items, errors } = await collectFromSources(sources);
	return { items, errors, sourceCount: sources.length };
}

/** One day's events from every connected calendar, in start order. */
export async function fetchAgenda(
	day: Date,
): Promise<Collected<CalendarEvent>> {
	const from = new Date(day);
	from.setHours(0, 0, 0, 0);
	const to = new Date(from);
	to.setDate(to.getDate() + 1);
	return fetchAgendaBetween(from, to);
}

/** Events in [from, to) from every connected calendar, in start order. */
export async function fetchAgendaBetween(
	from: Date,
	to: Date,
): Promise<Collected<CalendarEvent>> {
	const connected = await activeIntegrationIds();
	const sources = integrationBackends.flatMap((backend) => {
		const getAgenda = backend.getAgenda;
		if (!getAgenda || !connected.has(backend.id)) return [];
		return {
			id: backend.id,
			fetch: async () =>
				unwrap(
					await withIntegration(backend, (ctx) => getAgenda(ctx, { from, to })),
				),
		};
	});
	const { items, errors } = await collectFromSources(sources);
	return { items: sortByStart(items), errors };
}
