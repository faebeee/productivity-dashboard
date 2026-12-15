import { unwrap } from "@dashboard/core/result";
import { queryOptions } from "@tanstack/react-query";
import { integrationQueryKey } from "#/lib/query-keys";
import { UPTIMEROBOT_ID } from "./constants";
import { fetchUptimeIncidents, fetchUptimeMonitors } from "./fetchers";

const key = integrationQueryKey(UPTIMEROBOT_ID);

export const uptimeRobotQueries = {
	monitors: () =>
		queryOptions({
			queryKey: [...key, "monitors"],
			queryFn: async () => unwrap(await fetchUptimeMonitors()),
			// Requests are cached for a minute (see api/client.ts).
			refetchInterval: 60_000,
		}),
	incidents: () =>
		queryOptions({
			queryKey: [...key, "incidents"],
			queryFn: async () => unwrap(await fetchUptimeIncidents()),
			refetchInterval: 60_000,
		}),
};
