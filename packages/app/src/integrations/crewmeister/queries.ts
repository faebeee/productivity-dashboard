import { unwrap } from "@dashboard/core/result";
import { queryOptions } from "@tanstack/react-query";
import { integrationQueryKey } from "#/lib/query-keys";
import { CREWMEISTER_ID } from "./constants";
import {
	fetchCrewmeisterClock,
	fetchCrewmeisterOverview,
	fetchCrewmeisterWeek,
} from "./fetchers";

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

	/** One week day by day; `current`: today's time keeps counting. */
	week: (monday: string, current: boolean) =>
		queryOptions({
			queryKey: [...key, "week", monday],
			queryFn: async () => unwrap(await fetchCrewmeisterWeek(monday)),
			refetchInterval: current ? 60_000 : false,
			// Past weeks rarely change.
			staleTime: current ? 0 : 10 * 60_000,
		}),
};
