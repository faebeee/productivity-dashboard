import { queryOptions } from "@tanstack/react-query";
import { fetchCrewmeisterWorkedDays } from "#/integrations/crewmeister/fetchers";
import { fetchGitHubPrFlow } from "#/integrations/github/fetchers";
import { fetchSentryFirstSeenSince } from "#/integrations/sentry/fetchers";
import { fetchUptimeIncidentsSince } from "#/integrations/uptimerobot/fetchers";
import { fetchVercelProductionSince } from "#/integrations/vercel/fetchers";
import { queryKeys } from "#/lib/query-keys";
import { localDayKey } from "#/lib/time";

/**
 * Data only Trends reads. Each resolves to a Result (not a thrown error),
 * so a source that isn't connected just leaves its part out.
 */
const key = (...parts: unknown[]) => [
	...queryKeys.combined,
	"trends",
	...parts,
];

/** History changes slowly: refetch at most every 10 minutes. */
const STALE = 10 * 60_000;

export const trendsQueries = {
	prFlow: (from: Date, to: Date) =>
		queryOptions({
			queryKey: key("pr-flow", from.getTime(), to.getTime()),
			queryFn: () => fetchGitHubPrFlow(from, to),
			staleTime: STALE,
		}),
	deployments: (from: Date) =>
		queryOptions({
			queryKey: key("deployments", from.getTime()),
			queryFn: () => fetchVercelProductionSince(from),
			staleTime: STALE,
		}),
	newErrors: (from: Date) =>
		queryOptions({
			queryKey: key("new-errors", from.getTime()),
			queryFn: () => fetchSentryFirstSeenSince(from),
			staleTime: STALE,
		}),
	incidents: (from: Date) =>
		queryOptions({
			queryKey: key("incidents", from.getTime()),
			queryFn: () => fetchUptimeIncidentsSince(from),
			staleTime: STALE,
		}),
	worked: (from: Date, to: Date) =>
		queryOptions({
			queryKey: key("worked", from.getTime(), to.getTime()),
			queryFn: () =>
				fetchCrewmeisterWorkedDays(
					localDayKey(from.getTime()),
					localDayKey(to.getTime() - 1),
				),
			staleTime: STALE,
		}),
};
