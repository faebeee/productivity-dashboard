import { TTL, ttlByPath } from "@dashboard/platform/cache-ttl";
import { createHttpClient, type FetchFn } from "@dashboard/platform/http";
import { DEPLOYMENTS_PER_REQUEST, VERCEL_API, VERCEL_ID } from "../constants";
import {
	vercelDeploymentListSchema,
	vercelProjectListSchema,
	vercelTeamListSchema,
	vercelUserResponseSchema,
} from "./schemas";

/**
 * Thin, typed wrapper over the Vercel REST API. `teamId` undefined means
 * your personal account. No mapping, no policy.
 */
export function createVercelApi(connection: string, fetch?: FetchFn) {
	const http = createHttpClient({
		integrationId: VERCEL_ID,
		baseUrl: VERCEL_API,
		connection,
		fetch,
		ttl: ttlByPath(
			[
				[/^\/v2\/(user|teams)$/, TTL.stable],
				[/^\/v9\/projects$/, TTL.slow],
				// Builds change state within seconds: keep it near-live.
				[/^\/v6\/deployments$/, TTL.live],
			],
			TTL.list,
		),
	});

	return {
		/** The signed-in user. */
		user: () => http.get("/v2/user", vercelUserResponseSchema),

		/** Teams you're a member of. */
		teams: () => http.get("/v2/teams", vercelTeamListSchema, { limit: 100 }),

		/** One page of projects; pass the previous page's `pagination.next`. */
		projects: (teamId: string | undefined, from?: number) =>
			http.get("/v9/projects", vercelProjectListSchema, {
				teamId,
				limit: 100,
				from,
			}),

		/** Newest deployments of one project, or of the whole account/team. */
		deployments: (
			teamId: string | undefined,
			projectId?: string,
			limit = DEPLOYMENTS_PER_REQUEST,
			/** Only deployments created after this (Unix ms). */
			since?: number,
		) =>
			http.get("/v6/deployments", vercelDeploymentListSchema, {
				teamId,
				projectId,
				limit,
				since,
			}),
	};
}

export type VercelApi = ReturnType<typeof createVercelApi>;
