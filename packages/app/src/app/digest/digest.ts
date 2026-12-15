import type { AttentionItem } from "@dashboard/core/attention";
import type { WorkItem, WorkItemKind } from "@dashboard/core/work-item";
import { minutesOfDay } from "@dashboard/platform/preferences";

/** When the last digest notification went out (epoch ms, see lib/day-marks). */
export const DIGEST_SENT_MARK = "digest.sentAt";
/** Until when you read the digest page (epoch ms). */
export const DIGEST_READ_MARK = "digest.readAt";

/** A digest slot more than this late (the app was closed) is skipped. */
export const DIGEST_GRACE_MS = 2 * 60 * 60_000;
/** Without a mark, the digest looks back this far. */
export const DIGEST_DEFAULT_LOOKBACK_MS = 24 * 60 * 60_000;

/**
 * Pure: what's new but not urgent: My Work items updated after `since`
 * (up to `now`), minus what Urgent already shows. Newest first.
 */
export function digestItems(
	feed: readonly WorkItem[],
	urgent: readonly AttentionItem[],
	since: number,
	now: number,
): WorkItem[] {
	const urgentKeys = new Set(urgent.flatMap((i) => [i.id, i.url]));
	return feed
		.filter((item) => {
			const at = Date.parse(item.updatedAt);
			return (
				at > since &&
				at <= now + 60_000 &&
				!urgentKeys.has(item.id) &&
				!urgentKeys.has(item.url)
			);
		})
		.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

/**
 * Pure: the digest slot that is due now: the latest of today's `times`
 * that has passed, wasn't sent yet (after `lastSent`) and isn't older than
 * the grace period. Null when none is due.
 */
export function dueDigestSlot(
	times: readonly string[],
	now: Date,
	lastSent: number | null,
): Date | null {
	const slots = times
		.map((t) => {
			const minutes = minutesOfDay(t);
			const d = new Date(now);
			d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
			return d;
		})
		.filter((d) => d.getTime() <= now.getTime())
		.sort((a, b) => b.getTime() - a.getTime());
	const latest = slots[0];
	if (!latest) return null;
	if (lastSent !== null && lastSent >= latest.getTime()) return null;
	if (now.getTime() - latest.getTime() > DIGEST_GRACE_MS) return null;
	return latest;
}

const NOUNS: Record<WorkItemKind, [string, string]> = {
	pull_request: ["PR update", "PR updates"],
	assigned_pull_request: ["PR update", "PR updates"],
	review_request: ["review request", "review requests"],
	issue: ["ticket update", "ticket updates"],
	email: ["email", "emails"],
	error: ["error", "errors"],
	security_alert: ["security alert", "security alerts"],
	incident: ["incident", "incidents"],
};

/** Pure: "3 emails · 2 ticket updates", biggest group first. */
export function digestBreakdown(items: readonly WorkItem[]): string {
	const counts = new Map<string, number>();
	for (const item of items) {
		const [one] = NOUNS[item.kind];
		counts.set(one, (counts.get(one) ?? 0) + 1);
	}
	const plurals = new Map(Object.values(NOUNS));
	return [...counts.entries()]
		.sort((a, b) => b[1] - a[1])
		.map(([one, n]) => `${n} ${n === 1 ? one : (plurals.get(one) ?? one)}`)
		.join(" · ");
}

/** Pure: the digest notification, or null when nothing is new. */
export function digestNotification(
	items: readonly WorkItem[],
): { title: string; body: string } | null {
	if (items.length === 0) return null;
	return {
		title: `Digest: ${items.length} update${items.length === 1 ? "" : "s"} that can wait`,
		body: digestBreakdown(items),
	};
}
