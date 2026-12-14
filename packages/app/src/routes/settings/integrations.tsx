import { createRoute } from "@tanstack/react-router";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { connectionQueries } from "#/features/connections/queries";
import { integrationManifests } from "#/integrations/registry";
import { rootRoute } from "../__root";

// Loaded when first shown: kept out of the app's startup code.
const ConnectionsPage = lazyComponent(() =>
	import("#/features/connections/components/connections-page").then(
		(m) => m.ConnectionsPage,
	),
);

export const integrationsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/settings/integrations",
	loader: ({ context }) =>
		context.queryClient.ensureQueryData(connectionQueries.statuses()),
	component: IntegrationsRoute,
});

function IntegrationsRoute() {
	return (
		<>
			<PageHeader
				title="Integrations"
				description="Bring your own OAuth apps and connect your accounts. Credentials and tokens are encrypted on this device."
			/>
			<ConnectionsPage integrations={integrationManifests} />
		</>
	);
}
