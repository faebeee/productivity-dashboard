import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { WrapUpPage } from "#/app/wrap-up/wrap-up-page";
import { rootRoute } from "./__root";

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
