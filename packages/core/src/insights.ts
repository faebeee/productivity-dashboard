/** What you did: activity across sources, for a period (Daily review, Today, Live). */

export type ActivityKind =
	| "pr_merged"
	| "pr_opened"
	| "pr_reviewed"
	| "commit"
	| "issue_resolved"
	| "issue_worked"
	| "meeting"
	| "email_sent";

export interface ActivityItem {
	/** Globally unique: `${source}:${nativeId}` (+ kind when needed). */
	id: string;
	source: string;
	kind: ActivityKind;
	title: string;
	url: string;
	/** ISO: when it happened. */
	at: string;
	context?: string;
	/** Longer text when there is any, e.g. a commit message's body (AI summary). */
	description?: string;
	detailRef?: string;
	/** Repository or project it belongs to (filters, grouping). */
	project?: string;
}

export type SummaryRange = "today" | "since_last_workday" | "last_24_hours";

/**
 * Pure: the period a summary covers. "Since last workday" starts at 00:00 of
 * the previous weekday (Friday when it's Monday), the usual standup window.
 */
export function summaryRange(
	range: SummaryRange,
	now: Date,
): { from: Date; to: Date; title: string } {
	switch (range) {
		case "today": {
			const from = new Date(now);
			from.setHours(0, 0, 0, 0);
			return { from, to: now, title: "Today" };
		}
		case "last_24_hours":
			return {
				from: new Date(now.getTime() - 24 * 60 * 60 * 1000),
				to: now,
				title: "Last 24 hours",
			};
		case "since_last_workday": {
			const from = new Date(now);
			from.setHours(0, 0, 0, 0);
			const back = { 0: 2, 1: 3, 6: 1 }[from.getDay()] ?? 1; // Sun→Fri, Mon→Fri, Sat→Fri
			from.setDate(from.getDate() - back);
			const name = from.toLocaleDateString(undefined, { weekday: "long" });
			return {
				from,
				to: now,
				title: back === 1 ? "Since yesterday" : `Since ${name}`,
			};
		}
	}
}
