import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { TrendsPage } from "#/app/trends/trends-page";
import { rootRoute } from "./__root";

export const trendsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/trends",
	component: () => (
		<>
			<PageHeader
				title="Trends"
				description="How your weeks compare: output, reviews, meetings and focus time."
			/>
			<TrendsPage />
		</>
	),
});
