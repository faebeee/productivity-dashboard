import { withIntegration } from "@dashboard/platform/integration-runner";
import { uptimeRobotBackend, uptimeRobotService } from "./integration";

/** Entry points for the UI. They run in-process and return a Result. */

export const fetchUptimeMonitors = () =>
	withIntegration(uptimeRobotBackend, (ctx) =>
		uptimeRobotService(ctx).monitors(),
	);

export const fetchUptimeIncidents = () =>
	withIntegration(uptimeRobotBackend, (ctx) =>
		uptimeRobotService(ctx).incidents(new Date()),
	);

/** Incidents since `from` (Trends: delivery). */
export const fetchUptimeIncidentsSince = (from: Date) =>
	withIntegration(uptimeRobotBackend, (ctx) =>
		uptimeRobotService(ctx).incidentsSince(from),
	);
