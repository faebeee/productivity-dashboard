import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const DigestPage = lazyComponent(() =>
	import("#/app/digest/digest-page").then((m) => m.DigestPage),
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
