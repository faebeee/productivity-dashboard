import type { AttentionItem } from "@dashboard/core/attention";
import { makeWorkItemId, type WorkItem } from "@dashboard/core/work-item";
import type { ApiIncident, ApiMonitor } from "./api/schemas";
import { UPTIMEROBOT_DASHBOARD, UPTIMEROBOT_ID } from "./constants";

export type MonitorStatus = "down" | "looks_down" | "up" | "pending" | "paused";

export interface UptimeMonitor {
	id: number;
	name: string;
	/** What it checks: a URL, host or keyword target; null for heartbeats. */
	target: string | null;
	type: string | null;
	status: MonitorStatus;
	/** When the current outage started (down monitors only). */
	downSince: string | null;
	/** Why it's down, as UptimeRobot says ("Connection Timeout"…). */
	reason: string | null;
	/** Share of the last 24 hours it was up, 0–100; null without data. */
	uptime24h: number | null;
	tags: string[];
	/** The monitor in UptimeRobot's dashboard. */
	url: string;
}

export interface UptimeIncident {
	id: string;
	monitorId: number;
	monitorName: string;
	type: string | null;
	reason: string | null;
	startedAt: string;
	/** Null while it's ongoing. */
	resolvedAt: string | null;
	url: string;
}

const STATUS: Record<string, MonitorStatus> = {
	DOWN: "down",
	LOOKS_DOWN: "looks_down",
	UP: "up",
	STARTED: "pending",
	PAUSED: "paused",
};

/** Worst first: what the lists and the widget sort by. */
export const STATUS_ORDER: Record<MonitorStatus, number> = {
	down: 0,
	looks_down: 1,
	pending: 2,
	up: 3,
	paused: 4,
};

export const monitorUrl = (id: number) =>
	`${UPTIMEROBOT_DASHBOARD}/monitors/${id}`;

/** Pure: an ISO string, or Unix seconds or milliseconds, as ISO; null if unreadable. */
export function toIso(
	value: string | number | null | undefined,
): string | null {
	if (value === null || value === undefined || value === "") return null;
	const ms =
		typeof value === "number"
			? value < 1e12
				? value * 1000
				: value
			: Date.parse(value);
	return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/**
 * Pure: the 24-hour histogram as one percentage. The API doesn't say
 * whether a bucket's uptime is a fraction or a percentage: a value above 1
 * can only be a percentage.
 */
export function uptimePercent(
	histogram: readonly { uptime: number }[] | null | undefined,
): number | null {
	if (!histogram || histogram.length === 0) return null;
	const values = histogram.map((b) => b.uptime);
	const scale = Math.max(...values) > 1 ? 1 : 100;
	const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
	return Math.min(100, Math.max(0, mean * scale));
}

export function toMonitor(m: ApiMonitor): UptimeMonitor {
	const status = STATUS[m.status.toUpperCase()] ?? "pending";
	const failing = status === "down" || status === "looks_down";
	return {
		id: m.id,
		name: m.friendlyName,
		target: m.url?.trim() || null,
		type: m.type ?? null,
		status,
		downSince: failing ? toIso(m.lastIncident?.startedAt) : null,
		reason: failing ? m.lastIncident?.reason?.trim() || null : null,
		uptime24h: uptimePercent(m.lastDayUptimes?.histogram),
		tags: (m.tags ?? []).map((t) => t.name),
		url: monitorUrl(m.id),
	};
}

export function toIncident(i: ApiIncident): UptimeIncident | null {
	const startedAt = toIso(i.startedAt);
	if (!startedAt) return null;
	return {
		id: i.id,
		monitorId: i.monitor.id,
		monitorName: i.monitor.friendlyName?.trim() || `Monitor ${i.monitor.id}`,
		type: i.type ?? null,
		reason: i.reason?.trim() || null,
		startedAt,
		resolvedAt: toIso(i.resolvedAt),
		url: monitorUrl(i.monitor.id),
	};
}

export const sortMonitors = (monitors: readonly UptimeMonitor[]) =>
	[...monitors].sort(
		(a, b) =>
			STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
			a.name.localeCompare(b.name),
	);

/** "12 min", "3 h 5 min", "2 days". */
export function formatSpan(fromIso: string, to: Date): string {
	const minutes = Math.max(
		0,
		Math.round((to.getTime() - Date.parse(fromIso)) / 60_000),
	);
	if (minutes < 60) return `${minutes} min`;
	if (minutes < 48 * 60) {
		const h = Math.floor(minutes / 60);
		const m = minutes % 60;
		return m ? `${h} h ${m} min` : `${h} h`;
	}
	return `${Math.round(minutes / (24 * 60))} days`;
}

/**
 * Pure: down monitors are urgent right now. "Looks down" (UptimeRobot is
 * still confirming), paused and pending monitors aren't.
 */
export function monitorsToAttention(
	monitors: readonly UptimeMonitor[],
	now: Date,
): AttentionItem[] {
	return monitors
		.filter((m) => m.status === "down")
		.map((m) => ({
			id: makeWorkItemId(UPTIMEROBOT_ID, `monitor-${m.id}:down`),
			source: UPTIMEROBOT_ID,
			reason: "monitor_down" as const,
			urgency: "now" as const,
			title: `${m.name} is down`,
			url: m.url,
			at: m.downSince ?? now.toISOString(),
			label: m.downSince ? `Down for ${formatSpan(m.downSince, now)}` : "Down",
			context: [m.reason, m.target].filter(Boolean).join(" · ") || undefined,
		}));
}

/** Pure: incidents as feed items (Live, the digest, My Work). */
export function incidentToWorkItem(incident: UptimeIncident): WorkItem {
	const ongoing = incident.resolvedAt === null;
	const slow = incident.type === "SlowResponse";
	return {
		id: makeWorkItemId(UPTIMEROBOT_ID, `incident-${incident.id}`),
		source: UPTIMEROBOT_ID,
		kind: "incident",
		title: slow
			? `${incident.monitorName} responds slowly`
			: ongoing
				? `${incident.monitorName} is down`
				: `${incident.monitorName} was down`,
		url: incident.url,
		updatedAt: incident.resolvedAt ?? incident.startedAt,
		context: incident.reason ?? undefined,
		status: ongoing
			? "Ongoing"
			: `Resolved after ${formatSpan(incident.startedAt, new Date(incident.resolvedAt ?? incident.startedAt))}`,
		tags: incident.type ? [incident.type] : undefined,
	};
}
