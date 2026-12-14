import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { WeeklyReviewPage } from "#/app/weekly-review/weekly-review-page";
import { rootRoute } from "./__root";

export const weeklyReviewRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/review/week",
	component: () => (
		<>
			<PageHeader
				title="Weekly review"
				description="Your week in numbers, highlights and a report for your 1:1 or status update."
			/>
			<WeeklyReviewPage />
		</>
	),
});
