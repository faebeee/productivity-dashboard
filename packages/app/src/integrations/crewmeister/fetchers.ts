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

/** Worked and target time per day (Trends: rhythm). Days as "YYYY-MM-DD". */
export const fetchCrewmeisterWorkedDays = (from: string, to: string) =>
	withIntegration(crewmeisterBackend, (ctx) =>
		crewmeisterService(ctx).workedPerDay({ from, to }),
	);

/** One week, day by day (`monday` as "YYYY-MM-DD"). */
export const fetchCrewmeisterWeek = (monday: string) =>
	withIntegration(crewmeisterBackend, (ctx) =>
		crewmeisterService(ctx).week(monday, new Date()),
	);
