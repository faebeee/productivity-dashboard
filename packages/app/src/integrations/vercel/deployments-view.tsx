import { useQuery } from "@tanstack/react-query";
import { QueryState } from "#/components/widget-kit/query-state";
import { DeploymentSection } from "./deployment-list";
import { vercelQueries } from "./queries";
import type { DeploymentsResult } from "./service";

const WIDGET_RECENT_LIMIT = 8;

const isEmpty = (r: DeploymentsResult) =>
	r.active.length === 0 && r.recent.length === 0;

/** "Checked 4 projects · 1 skipped (…)". */
export function CheckedNote({ result }: { result: DeploymentsResult }) {
	return (
		<p className="px-1 text-xs text-muted-foreground">
			Checked {result.checked} source{result.checked === 1 ? "" : "s"}
			{result.skipped > 0 &&
				` · ${result.skipped} skipped (no access or project removed)`}
			. Choose projects in Preferences → Vercel.
		</p>
	);
}

/** Dashboard widget: deployments in progress, then the latest finished ones. */
export function DeploymentsWidget() {
	const query = useQuery(vercelQueries.deployments());
	return (
		<QueryState query={query} isEmpty={isEmpty} emptyMessage="No deployments.">
			{(result) => (
				<div className="space-y-3 py-1">
					<DeploymentSection title="Building" deployments={result.active} />
					<DeploymentSection
						title="Recent"
						deployments={result.recent.slice(0, WIDGET_RECENT_LIMIT)}
					/>
				</div>
			)}
		</QueryState>
	);
}
