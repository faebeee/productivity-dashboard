import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const WeeklyReviewPage = lazyRouteComponent(
	() => import("#/app/weekly-review/weekly-review-page"),
	"WeeklyReviewPage",
);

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
