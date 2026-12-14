import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const DailyReviewPage = lazyRouteComponent(
	() => import("#/app/daily-review/daily-review-page"),
	"DailyReviewPage",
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
