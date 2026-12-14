import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const TrendsPage = lazyComponent(() =>
	import("#/app/trends/trends-page").then((m) => m.TrendsPage),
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
