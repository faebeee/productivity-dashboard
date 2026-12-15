import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const LocalPage = lazyComponent(() =>
	import("#/features/local-folders/components/local-page").then(
		(m) => m.LocalPage,
	),
);

export const localRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/local",
	component: () => (
		<>
			<PageHeader
				title="Local"
				description="The git repositories on this computer: which branch you're on, what's uncommitted, and what's not pushed yet."
			/>
			<LocalPage />
		</>
	),
});
