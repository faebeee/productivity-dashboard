import { createRoute } from "@tanstack/react-router";
import { DigestPage } from "#/app/digest/digest-page";
import { PageHeader } from "#/app/shell/app-shell";
import { rootRoute } from "./__root";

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
