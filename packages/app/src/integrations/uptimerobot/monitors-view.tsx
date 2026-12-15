import { useQuery } from "@tanstack/react-query";
import { QueryState } from "#/components/widget-kit/query-state";
import { useNow } from "#/components/widget-kit/sync-status";
import type { UptimeMonitor } from "./mapper";
import { MonitorList } from "./monitor-list";
import { uptimeRobotQueries } from "./queries";

const WIDGET_LIMIT = 12;

/** "12 up · 1 down · 2 paused". */
export function statusSummary(monitors: readonly UptimeMonitor[]): string {
	const count = (s: UptimeMonitor["status"]) =>
		monitors.filter((m) => m.status === s).length;
	return [
		[count("down"), "down"],
		[count("looks_down"), "looking down"],
		[count("up"), "up"],
		[count("paused"), "paused"],
	]
		.filter(([n]) => (n as number) > 0)
		.map(([n, label]) => `${n} ${label}`)
		.join(" · ");
}

/** Dashboard widget: failing monitors first, then the rest. */
export function MonitorsWidget() {
	const query = useQuery(uptimeRobotQueries.monitors());
	const now = new Date(useNow());
	return (
		<QueryState
			query={query}
			isEmpty={(monitors) => monitors.length === 0}
			emptyMessage="No monitors yet. Add one in UptimeRobot."
		>
			{(monitors) => (
				<div className="space-y-1 py-1">
					<p className="px-1 text-xs text-muted-foreground">
						{statusSummary(monitors)}
					</p>
					<MonitorList monitors={monitors.slice(0, WIDGET_LIMIT)} now={now} />
					{monitors.length > WIDGET_LIMIT && (
						<p className="px-1 text-xs text-muted-foreground">
							{monitors.length - WIDGET_LIMIT} more on the UptimeRobot page.
						</p>
					)}
				</div>
			)}
		</QueryState>
	);
}
