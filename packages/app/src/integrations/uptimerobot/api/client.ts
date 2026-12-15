import { TTL, ttlByPath } from "@dashboard/platform/cache-ttl";
import { createHttpClient, type FetchFn } from "@dashboard/platform/http";
import {
	INCIDENT_LIMIT,
	MONITORS_PER_PAGE,
	UPTIMEROBOT_API,
	UPTIMEROBOT_ID,
} from "../constants";
import { incidentPageSchema, monitorPageSchema, userSchema } from "./schemas";

/**
 * Thin, typed wrapper over UptimeRobot's API v3. Read-only: the token vault
 * only sends GET requests to /v3/monitors, /v3/incidents and /v3/user/me.
 */
export function createUptimeRobotApi(connection: string, fetch?: FetchFn) {
	const http = createHttpClient({
		integrationId: UPTIMEROBOT_ID,
		baseUrl: UPTIMEROBOT_API,
		connection,
		fetch,
		ttl: ttlByPath(
			[
				[/^\/v3\/user\/me$/, TTL.stable],
				// The free plan allows 10 requests a minute: a minute's cache
				// keeps the page, the widget and Urgent well under it.
				[/^\/v3\/(monitors|incidents)$/, 60_000],
			],
			TTL.list,
		),
	});

	return {
		/** The account the key belongs to. */
		me: () => http.get("/v3/user/me", userSchema),

		/** One page of monitors; pass the previous page's cursor. */
		monitors: (cursor?: string) =>
			http.get("/v3/monitors", monitorPageSchema, {
				limit: MONITORS_PER_PAGE,
				cursor,
			}),

		/** Incidents that started after `since`, newest first. */
		incidents: (since: Date) =>
			http.get("/v3/incidents", incidentPageSchema, {
				started_after: since.toISOString(),
				limit: INCIDENT_LIMIT,
			}),
	};
}

export type UptimeRobotApi = ReturnType<typeof createUptimeRobotApi>;
