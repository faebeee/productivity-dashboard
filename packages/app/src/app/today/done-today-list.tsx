import { Badge } from "@dashboard/ui/components/badge";
import { useQuery } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { useMemo } from "react";
import { useItemClick } from "#/components/item-detail/item-detail-provider";
import { ItemIcon } from "#/components/source-kit/item-icon";
import { QueryState } from "#/components/widget-kit/query-state";
import { SourceErrors } from "#/components/widget-kit/source-errors";
import { activityQueries } from "#/features/activity/queries";
import { ACTIVITY_ITEM_KIND } from "#/features/activity/summary";
import { buildDoneToday, type DoneRow } from "./done-today";

const time = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
});

/**
 * What you did since 00:00 across your sources: PRs, reviews, issues,
 * commits and sent mail. Composes the Activity and Today features (hence `app/`).
 * Ticked-off Today items stay in "Your list"; meetings in "Your day".
 */
export function DoneTodayList() {
	const query = useQuery(activityQueries.range("today"));
	const done = useMemo(
		() => (query.data ? buildDoneToday(query.data.items) : undefined),
		[query.data],
	);
	return (
		<QueryState
			query={query}
			isEmpty={() => !done || (done.rows.length === 0 && done.emailsSent === 0)}
			emptyMessage="Nothing yet today. Merged PRs, reviews and commits show up here."
		>
			{({ errors }) => (
				<div className="space-y-2">
					<SourceErrors errors={errors} />
					<ul className="space-y-0.5">
						{done?.rows.map((row) => (
							<li key={row.id}>
								<DoneRowItem row={row} />
							</li>
						))}
					</ul>
					{done && done.emailsSent > 0 && (
						<p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
							<Mail className="size-3.5" />
							{done.emailsSent} email{done.emailsSent === 1 ? "" : "s"} sent
						</p>
					)}
				</div>
			)}
		</QueryState>
	);
}

function DoneRowItem({ row }: { row: DoneRow }) {
	const onClick = useItemClick(row);
	return (
		<a
			href={row.url}
			target="_blank"
			rel="noreferrer"
			onClick={onClick}
			className="flex items-center gap-2 rounded-md px-1 py-1 text-sm text-inherit no-underline hover:bg-accent/60"
		>
			<span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
				{time.format(new Date(row.at))}
			</span>
			<ItemIcon
				source={row.source}
				kind={ACTIVITY_ITEM_KIND[row.kind]}
				className="size-6"
			/>
			<Badge variant="secondary" className="shrink-0">
				{row.count && row.count > 1 ? `${row.count} commits` : row.label}
			</Badge>
			<span className="min-w-0 flex-1 truncate">{row.title}</span>
			{row.context && (
				<span className="hidden max-w-[35%] shrink-0 truncate text-xs text-muted-foreground sm:inline">
					{row.context}
				</span>
			)}
		</a>
	);
}
