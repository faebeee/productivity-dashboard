import { unwrap } from "@dashboard/core/result";
import { queryOptions } from "@tanstack/react-query";
import { integrationQueryKey } from "#/lib/query-keys";
import { CREWMEISTER_ID } from "./constants";
import { fetchCrewmeisterClock, fetchCrewmeisterOverview } from "./fetchers";

const key = integrationQueryKey(CREWMEISTER_ID);

export const crewmeisterQueries = {
	/** Clock status only: what the small widgets need. */
	clock: () =>
		queryOptions({
			queryKey: [...key, "clock"],
			queryFn: async () => unwrap(await fetchCrewmeisterClock()),
			refetchInterval: 60_000,
		}),

	overview: () =>
		queryOptions({
			queryKey: [...key, "overview"],
			queryFn: async () => unwrap(await fetchCrewmeisterOverview()),
			// Worked hours keep counting while you're clocked in.
			refetchInterval: 60_000,
		}),
};
