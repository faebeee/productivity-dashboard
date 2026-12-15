import { rootRoute } from "./__root";
import { aiUsageRoute } from "./ai-usage";
import { appRoute } from "./app-overview";
import { dashboardRoute } from "./dashboard";
import { digestRoute } from "./digest";
import { homeRoute } from "./home";
import { localRoute } from "./local";
import { reportRoute, reportsRoute } from "./reports";
import { reviewRoute } from "./review";
import { integrationsRoute } from "./settings/integrations";
import { preferencesRouteTree } from "./settings/preferences";
import { streamRoute } from "./stream";
import { todayRoute } from "./today";
import { trendsRoute } from "./trends";
import { urgentRoute } from "./urgent";
import { waitingRoute } from "./waiting";
import { weeklyReviewRoute } from "./weekly-review";
import { wrapUpRoute } from "./wrap-up";

/**
 * Every page of the app. Code-based (not file-based), so any shell mounts
 * the very same tree without generating its own.
 */
export const routeTree = rootRoute.addChildren([
	homeRoute,
	dashboardRoute,
	todayRoute,
	reviewRoute,
	weeklyReviewRoute,
	reportsRoute,
	reportRoute,
	trendsRoute,
	aiUsageRoute,
	localRoute,
	urgentRoute,
	waitingRoute,
	digestRoute,
	wrapUpRoute,
	streamRoute,
	appRoute,
	integrationsRoute,
	preferencesRouteTree,
]);
