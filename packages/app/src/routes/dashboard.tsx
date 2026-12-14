import type { WidgetDefinition } from "@dashboard/core/widget";
import { workScopeSchema } from "@dashboard/core/work-scope";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createRoute } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import { z } from "zod";
import {
	defaultDashboard,
	widgetCatalog,
	widgetGroupLabel,
} from "#/app/catalog";
import { PageHeader } from "#/app/shell/app-shell";
import { lazyComponent } from "#/components/lazy/lazy-component";
import { connectionQueries } from "#/features/connections/queries";
import { useIsIntegrationEnabled } from "#/features/contexts/use-contexts";
import { layoutQueries } from "#/features/dashboard/queries";
import { rootRoute } from "./__root";

/** Loaded when first opened, so the app starts with less code. */
const DashboardPage = lazyComponent(() =>
	import("#/features/dashboard/components/dashboard-page").then(
		(m) => m.DashboardPage,
	),
);

const searchSchema = z.object({
	// Optional so the default ("all") keeps a clean URL; invalid values are dropped.
	scope: workScopeSchema.optional().catch(undefined),
});

export const dashboardRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/dashboard",
	validateSearch: searchSchema,
	loader: ({ context }) =>
		Promise.all([
			context.queryClient.ensureQueryData(layoutQueries.current()),
			context.queryClient.ensureQueryData(connectionQueries.statuses()),
		]),
	component: DashboardRoute,
});

function DashboardRoute() {
	const { scope = "all" } = dashboardRoute.useSearch();
	const navigate = dashboardRoute.useNavigate();
	const isEnabled = useIsIntegrationEnabled();
	const { data: statuses } = useSuspenseQuery(connectionQueries.statuses());
	const isAvailable = useCallback(
		(widget: WidgetDefinition) =>
			!widget.integrationId || isEnabled(widget.integrationId),
		[isEnabled],
	);
	const isReady = useMemo(() => {
		const ready = new Set(
			statuses
				.filter((s) => s.configured && s.connected)
				.map((s) => s.integrationId),
		);
		return (widget: WidgetDefinition) =>
			!widget.integrationId ||
			(ready.has(widget.integrationId) && isEnabled(widget.integrationId));
	}, [statuses, isEnabled]);
	return (
		<>
			<PageHeader title="Dashboard" />
			<DashboardPage
				catalog={widgetCatalog}
				defaultPlacements={defaultDashboard}
				groupLabel={widgetGroupLabel}
				isAvailable={isAvailable}
				isReady={isReady}
				scope={scope}
				onScopeChange={(next) =>
					navigate({
						search: { scope: next === "all" ? undefined : next },
						replace: true,
						resetScroll: false,
					})
				}
			/>
		</>
	);
}
