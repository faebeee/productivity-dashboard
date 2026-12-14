import { type SummaryRange, summaryRange } from "@dashboard/core/insights";
import { queryOptions } from "@tanstack/react-query";
import { queryKeys } from "#/lib/query-keys";
import { fetchActivity } from "./fetchers";

export const activityQueries = {
	/** What you did in the range, from every source that reports activity. */
	range: (range: SummaryRange) =>
		queryOptions({
			queryKey: [...queryKeys.combined, "activity", range],
			queryFn: () => {
				const { from, to } = summaryRange(range, new Date());
				return fetchActivity(from, to);
			},
			staleTime: 5 * 60_000,
		}),

	/** What you did in [from, to) (weekly review, trends). Pass whole days. */
	between: (from: Date, to: Date) =>
		queryOptions({
			queryKey: [
				...queryKeys.combined,
				"activity-between",
				from.getTime(),
				to.getTime(),
			],
			queryFn: () => fetchActivity(from, to),
			staleTime: 5 * 60_000,
		}),
};
