import { useQuery } from "@tanstack/react-query";
import { Activity, CircleX, Gauge, History, ListChecks } from "lucide-react";
import {
	OverviewSection,
	StatGrid,
	StatTile,
} from "#/components/overview-kit/overview-kit";
import { useNow } from "#/components/widget-kit/sync-status";
import type { UptimeMonitor } from "./mapper";
import { formatUptime, IncidentList, MonitorList } from "./monitor-list";
import { statusSummary } from "./monitors-view";
import { uptimeRobotQueries } from "./queries";

const withStatus = (
	monitors: readonly UptimeMonitor[],
	status: UptimeMonitor["status"],
) => monitors.filter((m) => m.status === status);

/** "Checkout API", "Checkout API and 2 more", plus any still being confirmed. */
function downHint(monitors: readonly UptimeMonitor[]): string {
	const down = withStatus(monitors, "down");
	const confirming = withStatus(monitors, "looks_down").length;
	const names =
		down.length === 0
			? ""
			: down.length === 1
				? (down[0]?.name ?? "")
				: `${down[0]?.name} and ${down.length - 1} more`;
	const checking = confirming ? `${confirming} being confirmed` : "";
	return [names, checking].filter(Boolean).join(" · ") || "All monitors are up";
}

/** Mean 24-hour uptime of the monitors that are checked and have data. */
function averageUptime(monitors: readonly UptimeMonitor[]): number | null {
	const values = monitors.flatMap((m) =>
		m.status !== "paused" && m.uptime24h !== null ? [m.uptime24h] : [],
	);
	return values.length
		? values.reduce((sum, v) => sum + v, 0) / values.length
		: null;
}

export function UptimeRobotOverview() {
	const monitors = useQuery(uptimeRobotQueries.monitors());
	const incidents = useQuery(uptimeRobotQueries.incidents());
	const now = new Date(useNow());

	return (
		<div className="space-y-6">
			<StatGrid>
				<StatTile
					label="Down now"
					icon={CircleX}
					query={monitors}
					value={(m) => withStatus(m, "down").length}
					hint={downHint}
				/>
				<StatTile
					label="Monitors"
					icon={ListChecks}
					query={monitors}
					value={(m) => m.length}
					hint={(m) => statusSummary(m) || "None yet"}
				/>
				<StatTile
					label="Uptime, last 24 hours"
					icon={Gauge}
					query={monitors}
					value={(m) => {
						const uptime = averageUptime(m);
						return uptime === null ? "—" : formatUptime(uptime);
					}}
					hint={() => "Average across active monitors"}
				/>
				<StatTile
					label="Incidents, last 7 days"
					icon={History}
					query={incidents}
					value={(i) => i.length}
					hint={(i) =>
						i.filter((x) => x.resolvedAt === null).length
							? `${i.filter((x) => x.resolvedAt === null).length} ongoing`
							: "None ongoing"
					}
				/>
			</StatGrid>

			<div className="grid gap-4 xl:grid-cols-2">
				<OverviewSection
					title="Monitors"
					icon={Activity}
					query={monitors}
					count={(m) => m.length}
					isEmpty={(m) => m.length === 0}
					emptyMessage="No monitors yet. Add one in UptimeRobot."
				>
					{(m) => <MonitorList monitors={m} now={now} />}
				</OverviewSection>
				<OverviewSection
					title="Incidents, last 7 days"
					icon={History}
					query={incidents}
					count={(i) => i.length}
					isEmpty={(i) => i.length === 0}
					emptyMessage="No incidents in the last 7 days."
				>
					{(i) => <IncidentList incidents={i} />}
				</OverviewSection>
			</div>
		</div>
	);
}
