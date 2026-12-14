import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const WeeklyReviewPage = lazyComponent(() =>
	import("#/app/weekly-review/weekly-review-page").then(
		(m) => m.WeeklyReviewPage,
	),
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
