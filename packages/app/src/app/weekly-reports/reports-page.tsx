import { preferences, viewedContext } from "@dashboard/platform/preferences";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight, FileText } from "lucide-react";
import { useSyncExternalStore } from "react";
import { QueryState } from "#/components/widget-kit/query-state";
import { weeklyReportQueries } from "./queries";
import { snapshotSummary } from "./snapshot";

const saved = new Intl.DateTimeFormat(undefined, {
	weekday: "short",
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
});

/** Saved weekly reports of the viewed context, newest week first. */
export function ReportsPage() {
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const reports = useQuery(weeklyReportQueries.list(viewedContext(prefs).id));
	const { enabled, time } = prefs.weeklyReport;

	return (
		<div className="max-w-3xl space-y-3">
			<p className="text-sm text-muted-foreground">
				{enabled
					? `Every Friday at ${time} the week's report is saved here. Saved reports can't be changed or deleted.`
					: "Saving weekly reports is turned off (Preferences → General). Reports saved before stay here."}
			</p>
			<QueryState
				query={reports}
				isEmpty={(list) => list.length === 0}
				emptyMessage={
					enabled
						? `No reports yet. The first one is saved on Friday at ${time}.`
						: "No reports yet."
				}
			>
				{(list) => (
					<ul className="divide-y rounded-xl border bg-card shadow-xs">
						{list.map((report) => (
							<li key={report.id}>
								<Link
									to="/reports/$reportId"
									params={{ reportId: report.id }}
									className="flex items-center gap-3 px-4 py-3 no-underline hover:bg-muted/50"
								>
									<FileText className="size-4 shrink-0 text-muted-foreground" />
									<div className="min-w-0 flex-1">
										<p className="truncate text-sm font-medium">
											{report.snapshot.title}
										</p>
										<p className="truncate text-xs text-muted-foreground">
											{snapshotSummary(report.snapshot)}
										</p>
									</div>
									<span className="hidden text-xs text-muted-foreground sm:inline">
										Saved {saved.format(report.createdAt)}
									</span>
									<ChevronRight className="size-4 text-muted-foreground" />
								</Link>
							</li>
						))}
					</ul>
				)}
			</QueryState>
		</div>
	);
}
