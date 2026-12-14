import { preferences } from "@dashboard/platform/preferences";
import { Button } from "@dashboard/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CheckCheck, Inbox } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";
import { useSources } from "#/components/source-kit/source-context";
import { QueryState } from "#/components/widget-kit/query-state";
import { SourceErrors } from "#/components/widget-kit/source-errors";
import { WorkItemList } from "#/components/work-item/work-item-list";
import { useAttention } from "#/features/attention/queries";
import { feedQueries } from "#/features/feed/queries";
import { useMark, useMarksReady, writeMark } from "#/lib/day-marks";
import { formatRelative } from "#/lib/time";
import { Card } from "../daily-review/review-card";
import {
	DIGEST_DEFAULT_LOOKBACK_MS,
	DIGEST_READ_MARK,
	digestBreakdown,
	digestItems,
} from "./digest";

/**
 * The digest: what changed in your tools that isn't urgent, since you last
 * read it, grouped by source. Urgent things stay in Urgent and notify on
 * their own; this is the batch you look at a few times a day.
 */
export function DigestPage() {
	const feed = useQuery(feedQueries.all());
	const urgent = useAttention();
	const sources = useSources();
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const readMark = useMark(DIGEST_READ_MARK);
	// Until the marks load, "since you last read it" isn't known yet.
	const ready = useMarksReady();
	const now = Date.now();
	const since = readMark ? Number(readMark) : now - DIGEST_DEFAULT_LOOKBACK_MS;

	const items = useMemo(
		() =>
			feed.data && ready
				? digestItems(feed.data.items, urgent.data?.items ?? [], since, now)
				: [],
		[feed.data, urgent.data, since, now, ready],
	);
	const bySource = useMemo(() => {
		const groups = new Map<string, typeof items>();
		for (const item of items)
			groups.set(item.source, [...(groups.get(item.source) ?? []), item]);
		return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
	}, [items]);

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-3">
				<p className="min-w-0 flex-1 text-sm text-muted-foreground">
					{readMark
						? `Since you last read it, ${formatRelative(new Date(since).toISOString())}.`
						: "The last 24 hours."}{" "}
					{items.length > 0 && digestBreakdown(items)}
				</p>
				<Button
					size="sm"
					disabled={items.length === 0}
					onClick={() => writeMark(DIGEST_READ_MARK, String(Date.now()))}
				>
					<CheckCheck /> Mark all as read
				</Button>
			</div>
			<p className="text-xs text-muted-foreground">
				{prefs.digest.enabled && prefs.notifications
					? `A notification sums this up at ${prefs.digest.times.join(" and ")}.`
					: "Digest notifications are off."}{" "}
				<Link to="/settings/preferences/general" className="underline">
					Change in Preferences
				</Link>
				.
			</p>

			<QueryState
				query={feed}
				isEmpty={() => ready && items.length === 0}
				emptyMessage="Nothing new that can wait. Urgent things are under Urgent."
			>
				{({ errors }) => (
					<div className="space-y-4">
						<SourceErrors errors={errors} />
						{!ready && (
							<p className="text-sm text-muted-foreground">Loading…</p>
						)}
						<div className="grid items-start gap-4 xl:grid-cols-2">
							{bySource.map(([source, sourceItems]) => (
								<Card
									key={source}
									title={`${sources[source]?.name ?? source} · ${sourceItems.length}`}
									icon={sources[source]?.icon ?? Inbox}
								>
									<WorkItemList items={sourceItems} />
								</Card>
							))}
						</div>
					</div>
				)}
			</QueryState>
		</div>
	);
}
