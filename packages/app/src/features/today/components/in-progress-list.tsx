import { useQuery } from "@tanstack/react-query";
import { QueryState } from "#/components/widget-kit/query-state";
import { SourceErrors } from "#/components/widget-kit/source-errors";
import { WorkItemList } from "#/components/work-item/work-item-list";
import type { InProgress } from "../fetchers";
import { todayQueries } from "../queries";

/** Whether any connected source reports work in progress (e.g. Jira). */
export function useHasInProgressSources(): boolean {
	const query = useQuery(todayQueries.inProgress());
	// Until it's known, assume yes: a skeleton beats a card popping in.
	return query.data ? query.data.sourceCount > 0 : true;
}

/** Issues you're working on right now: in progress and assigned to you. */
export function InProgressList() {
	const query = useQuery(todayQueries.inProgress());
	return (
		<QueryState
			query={query}
			isEmpty={(data: InProgress) =>
				data.items.length === 0 && data.errors.length === 0
			}
			emptyMessage="Nothing in progress. Issues assigned to you in an In Progress status show up here."
		>
			{({ items, errors }) => (
				<div className="space-y-2">
					<SourceErrors errors={errors} />
					<WorkItemList items={items} />
				</div>
			)}
		</QueryState>
	);
}
