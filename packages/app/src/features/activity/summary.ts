import type { ActivityItem, ActivityKind } from "@dashboard/core/insights";
import type { ItemKind } from "#/components/source-kit/item-icon";

/** Which row icon each kind of activity gets. */
export const ACTIVITY_ITEM_KIND: Record<ActivityKind, ItemKind> = {
	pr_merged: "pull_request",
	pr_opened: "pull_request",
	pr_reviewed: "review_request",
	commit: "commit",
	issue_resolved: "issue",
	issue_worked: "issue",
	meeting: "meeting",
	email_sent: "email",
};

/** Order and wording of summary groups. Counted kinds become one line. */
export const ACTIVITY_GROUPS: {
	kind: ActivityKind;
	label: string;
	/** Too many to list in a standup: report a count instead. */
	countOnly?: boolean;
}[] = [
	{ kind: "pr_merged", label: "Merged" },
	{ kind: "issue_resolved", label: "Resolved" },
	{ kind: "commit", label: "Committed" },
	{ kind: "pr_opened", label: "Opened" },
	{ kind: "pr_reviewed", label: "Reviewed" },
	{ kind: "issue_worked", label: "Worked on" },
	{ kind: "meeting", label: "Meetings", countOnly: true },
	{ kind: "email_sent", label: "Emails sent", countOnly: true },
];

export interface ActivityGroup {
	kind: ActivityKind;
	label: string;
	countOnly: boolean;
	items: ActivityItem[];
}

/** Pure: activity grouped in display order (empty groups dropped). */
export function groupActivity(items: readonly ActivityItem[]): ActivityGroup[] {
	return ACTIVITY_GROUPS.map(({ kind, label, countOnly = false }) => ({
		kind,
		label,
		countOnly,
		items: items.filter((i) => i.kind === kind),
	})).filter((g) => g.items.length > 0);
}

/**
 * Pure: commits condensed per repo and branch (their `context`), busiest
 * first: "5 commits to acme/web (feature/cart): Fix rounding".
 */
export function summarizeCommits(items: readonly ActivityItem[]): string[] {
	const byPlace = new Map<string, ActivityItem[]>();
	for (const item of items) {
		const place = item.context ?? "unknown";
		byPlace.set(place, [...(byPlace.get(place) ?? []), item]);
	}
	return [...byPlace.entries()]
		.sort((a, b) => b[1].length - a[1].length)
		.map(([place, commits]) => {
			const latest = [...commits].sort(
				(a, b) => Date.parse(b.at) - Date.parse(a.at),
			)[0];
			const count = `${commits.length} commit${commits.length === 1 ? "" : "s"}`;
			return `${count} to ${place}${latest ? `: ${latest.title}` : ""}`;
		});
}
