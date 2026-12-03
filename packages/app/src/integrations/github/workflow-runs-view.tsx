import { useQuery } from "@tanstack/react-query";
import { QueryState } from "#/components/widget-kit/query-state";
import { WorkflowRunList } from "#/components/workflow-run/workflow-run-list";
import { githubQueries } from "./queries";
import type { WorkflowRunsResult } from "./workflow-runs";

const WIDGET_RECENT_LIMIT = 5;

/** Full list: all running runs, plus recent completed ones. Used in the overview. */
export function WorkflowRuns({ result }: { result: WorkflowRunsResult }) {
	return (
		<div className="space-y-2">
			<WorkflowRunList running={result.running} recent={result.recent} />
			<p className="px-1 text-xs text-muted-foreground">
				Checked {result.checkedRepos} repositor
				{result.checkedRepos === 1 ? "y" : "ies"}
				{result.skippedRepos > 0 &&
					` · ${result.skippedRepos} skipped (no access or Actions disabled)`}
				.
			</p>
		</div>
	);
}

/** Dashboard widget body: running runs only, with a small recent footer. */
export function WorkflowRunsWidget() {
	const query = useQuery(githubQueries.workflowRuns());
	return (
		<QueryState
			query={query}
			isEmpty={(r) => r.running.length === 0 && r.recent.length === 0}
			emptyMessage="No workflow runs."
		>
			{(result) => (
				<WorkflowRunList
					running={result.running}
					recent={result.recent.slice(0, WIDGET_RECENT_LIMIT)}
				/>
			)}
		</QueryState>
	);
}
