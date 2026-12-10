import type { ActivityItem, ActivityKind } from "@dashboard/core/insights";
import { ACTIVITY_GROUPS } from "#/features/activity/summary";

/** One line of "Done so far": an activity, or a bundle of commits. */
export interface DoneRow {
	id: string;
	/** Newest activity in the row. */
	at: string;
	kind: ActivityKind;
	/** "Merged", "Committed"… */
	label: string;
	title: string;
	context?: string;
	source: string;
	url: string;
	detailRef?: string;
	/** Commits bundled into this row (commits only). */
	count?: number;
}

export interface DoneToday {
	rows: DoneRow[];
	emailsSent: number;
}

const LABELS = Object.fromEntries(
	ACTIVITY_GROUPS.map((g) => [g.kind, g.label]),
) as Record<ActivityKind, string>;

const newestFirst = (a: { at: string }, b: { at: string }) =>
	Date.parse(b.at) - Date.parse(a.at);

/**
 * Pure: today's activity for the Today page, newest first.
 *
 * - Meetings are left out: "Your day" already shows them.
 * - Sent mail becomes one count.
 * - Commits are bundled per repo and branch, titled by the latest one.
 */
export function buildDoneToday(activity: readonly ActivityItem[]): DoneToday {
	const commitsByPlace = new Map<string, ActivityItem[]>();
	const rows: DoneRow[] = [];
	let emailsSent = 0;

	for (const item of activity) {
		if (item.kind === "meeting") continue;
		if (item.kind === "email_sent") {
			emailsSent++;
			continue;
		}
		if (item.kind === "commit") {
			const place = `${item.source}\u0000${item.context ?? ""}`;
			commitsByPlace.set(place, [...(commitsByPlace.get(place) ?? []), item]);
			continue;
		}
		rows.push({
			id: item.id,
			at: item.at,
			kind: item.kind,
			label: LABELS[item.kind],
			title: item.title,
			context: item.context,
			source: item.source,
			url: item.url,
			detailRef: item.detailRef,
		});
	}

	for (const commits of commitsByPlace.values()) {
		const [latest] = [...commits].sort(newestFirst);
		if (!latest) continue;
		rows.push({
			id: latest.id,
			at: latest.at,
			kind: "commit",
			label: LABELS.commit,
			title: latest.title,
			context: latest.context,
			source: latest.source,
			url: latest.url,
			detailRef: latest.detailRef,
			count: commits.length,
		});
	}

	return { rows: rows.sort(newestFirst), emailsSent };
}
