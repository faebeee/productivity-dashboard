import type { UptimeRobotApi } from "./api/client";
import {
	FEED_WINDOW_DAYS,
	INCIDENT_LIMIT,
	INCIDENT_WINDOW_DAYS,
	MONITOR_PAGE_LIMIT,
} from "./constants";
import {
	sortMonitors,
	toIncident,
	toMonitor,
	type UptimeIncident,
	type UptimeMonitor,
} from "./mapper";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The cursor in a `nextLink`, or undefined at the end. */
export function nextCursor(nextLink: string | null | undefined) {
	if (!nextLink) return undefined;
	try {
		return (
			new URL(nextLink, "https://api.uptimerobot.com").searchParams.get(
				"cursor",
			) ?? undefined
		);
	} catch {
		return undefined;
	}
}

/**
 * Pure: the start of the incident window, at 00:00 UTC so the request (and
 * its cache entry) stays the same all day.
 */
export function incidentWindowStart(now: Date): Date {
	const start = new Date(now.getTime() - INCIDENT_WINDOW_DAYS * DAY_MS);
	start.setUTCHours(0, 0, 0, 0);
	return start;
}

export function createUptimeRobotService(api: UptimeRobotApi) {
	return {
		/** Every monitor, worst status first. */
		async monitors(): Promise<UptimeMonitor[]> {
			const monitors: UptimeMonitor[] = [];
			let cursor: string | undefined;
			for (let page = 0; page < MONITOR_PAGE_LIMIT; page++) {
				const { data, nextLink } = await api.monitors(cursor);
				monitors.push(...data.map(toMonitor));
				cursor = nextCursor(nextLink);
				if (!cursor) break;
			}
			return sortMonitors(monitors);
		},

		/** Incidents of the last week, newest first. */
		async incidents(now: Date): Promise<UptimeIncident[]> {
			const { data } = await api.incidents(incidentWindowStart(now));
			return data
				.flatMap((i) => toIncident(i) ?? [])
				.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
		},

		/**
		 * Incidents that started since `from` (Trends: time to recover),
		 * newest first. One page: capped at INCIDENT_LIMIT.
		 */
		async incidentsSince(
			from: Date,
		): Promise<{ incidents: UptimeIncident[]; capped: boolean }> {
			const { data } = await api.incidents(from);
			return {
				incidents: data
					.flatMap((i) => toIncident(i) ?? [])
					.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)),
				capped: data.length >= INCIDENT_LIMIT,
			};
		},

		/** Incidents recent enough to be news (Live, digest, My Work). */
		async recentIncidents(now: Date): Promise<UptimeIncident[]> {
			const cutoff = now.getTime() - FEED_WINDOW_DAYS * DAY_MS;
			return (await this.incidents(now)).filter(
				(i) => Date.parse(i.resolvedAt ?? i.startedAt) >= cutoff,
			);
		},
	};
}
