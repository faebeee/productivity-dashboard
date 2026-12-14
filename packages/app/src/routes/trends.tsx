import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const TrendsPage = lazyRouteComponent(
	() => import("#/app/trends/trends-page"),
	"TrendsPage",
);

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
