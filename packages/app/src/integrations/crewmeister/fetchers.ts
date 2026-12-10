import { withIntegration } from "@dashboard/platform/integration-runner";
import { crewmeisterBackend, crewmeisterService } from "./integration";

/** Entry points for the UI. They run in-process and return a Result. */

export const fetchCrewmeisterClock = () =>
	withIntegration(crewmeisterBackend, (ctx) =>
		crewmeisterService(ctx).clockStatus(new Date()),
	);

export const fetchCrewmeisterOverview = () =>
	withIntegration(crewmeisterBackend, (ctx) =>
		crewmeisterService(ctx).overview(new Date()),
	);
