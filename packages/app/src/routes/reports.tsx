import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const ReportsPage = lazyComponent(() =>
	import("#/app/weekly-reports/reports-page").then((m) => m.ReportsPage),
);
const ReportPage = lazyComponent(() =>
	import("#/app/weekly-reports/report-page").then((m) => m.ReportPage),
);

export const reportsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/reports",
	component: () => (
		<>
			<PageHeader
				title="Reports"
				description="Your weekly reports, saved every Friday afternoon as they were."
			/>
			<ReportsPage />
		</>
	),
});

export const reportRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/reports/$reportId",
	component: function ReportRoute() {
		const { reportId } = reportRoute.useParams();
		return <ReportPage key={reportId} reportId={reportId} />;
	},
});
