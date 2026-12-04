import { useQuery } from "@tanstack/react-query";
import { CircleX, Globe, History, Loader2, Rocket } from "lucide-react";
import {
	OverviewSection,
	StatGrid,
	StatTile,
} from "#/components/overview-kit/overview-kit";
import { formatRelative } from "#/lib/time";
import { DeploymentList } from "./deployment-list";
import { CheckedNote } from "./deployments-view";
import { vercelQueries } from "./queries";

export function VercelOverview() {
	const query = useQuery(vercelQueries.deployments());

	return (
		<div className="space-y-6">
			<StatGrid>
				<StatTile
					label="Building now"
					icon={Loader2}
					query={query}
					value={(r) => r.active.length}
					hint={(r) =>
						r.active[0]
							? `Latest started ${formatRelative(r.active[0].createdAt)}`
							: "Nothing in progress"
					}
				/>
				<StatTile
					label="Failed recently"
					icon={CircleX}
					query={query}
					value={(r) => r.recent.filter((d) => d.state === "error").length}
					hint={(r) => `Of the last ${r.recent.length} finished`}
				/>
				<StatTile
					label="Production down"
					icon={Globe}
					query={query}
					value={(r) => r.production.filter((d) => d.state === "error").length}
					hint={(r) =>
						`${r.production.length} project${r.production.length === 1 ? "" : "s"} with a production deployment`
					}
				/>
				<StatTile
					label="Last deployment"
					icon={Rocket}
					query={query}
					value={(r) => {
						const latest = r.active[0] ?? r.recent[0];
						return latest ? formatRelative(latest.createdAt) : "—";
					}}
					hint={(r) =>
						(r.active[0] ?? r.recent[0])?.project ?? "No deployments"
					}
				/>
			</StatGrid>

			<div className="grid gap-4 xl:grid-cols-2">
				<OverviewSection
					title="Building"
					icon={Loader2}
					query={query}
					count={(r) => r.active.length}
					isEmpty={(r) => r.active.length === 0}
					emptyMessage="No deployments in progress."
				>
					{(r) => <DeploymentList deployments={r.active} />}
				</OverviewSection>
				<OverviewSection
					title="Production"
					icon={Globe}
					query={query}
					count={(r) => r.production.length}
					isEmpty={(r) => r.production.length === 0}
					emptyMessage="No recent production deployments."
				>
					{(r) => <DeploymentList deployments={r.production} />}
				</OverviewSection>
				<OverviewSection
					title="Recent deployments"
					icon={History}
					query={query}
					count={(r) => r.recent.length}
					isEmpty={(r) => r.recent.length === 0}
					emptyMessage="No finished deployments."
					className="xl:col-span-2"
				>
					{(r) => (
						<div className="space-y-2">
							<DeploymentList deployments={r.recent} />
							<CheckedNote result={r} />
						</div>
					)}
				</OverviewSection>
			</div>
		</div>
	);
}
