import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const DigestPage = lazyRouteComponent(
	() => import("#/app/digest/digest-page"),
	"DigestPage",
);

export const digestRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/digest",
	component: () => (
		<>
			<PageHeader
				title="Digest"
				description="What changed that isn't urgent, in one batch instead of a stream of interruptions."
			/>
			<DigestPage />
		</>
	),
});
