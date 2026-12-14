import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const DailyReviewPage = lazyComponent(() =>
	import("#/app/daily-review/daily-review-page").then((m) => m.DailyReviewPage),
);

export const reviewRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/review",
	component: ReviewRoute,
});

function ReviewRoute() {
	return (
		<>
			<PageHeader
				title="Daily review"
				description="What you did since your last workday, today's plan and blockers, ready for your standup."
			/>
			<DailyReviewPage />
		</>
	);
}
