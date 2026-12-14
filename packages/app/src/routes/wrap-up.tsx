import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const WrapUpPage = lazyComponent(() =>
	import("#/app/wrap-up/wrap-up-page").then((m) => m.WrapUpPage),
);

export const wrapUpRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/wrap-up",
	component: () => (
		<>
			<PageHeader
				title="Wrap up your day"
				description="What you got done, what's still open, and a look at tomorrow."
			/>
			<WrapUpPage />
		</>
	),
});
