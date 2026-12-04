import { unwrap } from "@dashboard/core/result";
import { queryOptions } from "@tanstack/react-query";
import { integrationQueryKey } from "#/lib/query-keys";
import { VERCEL_ID } from "./constants";
import { fetchVercelDeployments } from "./fetchers";

const key = integrationQueryKey(VERCEL_ID);

export const vercelQueries = {
	deployments: () =>
		queryOptions({
			queryKey: [...key, "deployments"],
			queryFn: async () => unwrap(await fetchVercelDeployments()),
			// Builds change state while running; poll for a near-live view.
			refetchInterval: 30_000,
		}),
};
