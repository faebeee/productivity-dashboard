import type { UptimeIncident } from "#/integrations/uptimerobot/mapper";
import type { VercelDeployment } from "#/integrations/vercel/mapper";
import { type Week, weekIndexOf } from "#/lib/weeks";
import { median } from "./pr-stats";

/**
 * Pure: how you ship, DORA-style: how often production deploys happen,
 * how many fail, how long builds take, new errors, and how fast outages
 * are fixed.
 */

export interface DeliveryWeek {
	week: Week;
	deploys: number;
	failed: number;
	newErrors: number;
	incidents: number;
	downtimeMinutes: number;
	partial: boolean;
}

export interface DeliveryInput {
	deployments: readonly VercelDeployment[];
	/** First-seen times of new Sentry issues (ISO). */
	newErrors: readonly string[];
	incidents: readonly UptimeIncident[];
	now: Date;
}

const isDowntime = (i: UptimeIncident) =>
	!i.type || i.type.toLowerCase() === "downtime";

/** Minutes of an incident inside [from, to), up to now when it's ongoing. */
const downtimeIn = (
	i: UptimeIncident,
	from: number,
	to: number,
	now: number,
) => {
	const start = Math.max(Date.parse(i.startedAt), from);
	const end = Math.min(i.resolvedAt ? Date.parse(i.resolvedAt) : now, to);
	return Math.max(0, (end - start) / 60_000);
};

export function deliveryWeeks(
	weeks: readonly Week[],
	input: DeliveryInput,
): DeliveryWeek[] {
	const now = input.now.getTime();
	const rows = weeks.map((week) => ({
		week,
		deploys: 0,
		failed: 0,
		newErrors: 0,
		incidents: 0,
		downtimeMinutes: 0,
		partial: week.to.getTime() > now,
	}));
	const at = (iso: string) => weekIndexOf(weeks, new Date(iso));
	for (const d of input.deployments) {
		// Still building or canceled: neither shipped nor failed.
		if (d.state !== "ready" && d.state !== "error") continue;
		const row = rows[at(d.createdAt) ?? -1];
		if (!row) continue;
		row.deploys++;
		if (d.state === "error") row.failed++;
	}
	for (const iso of input.newErrors) {
		const row = rows[at(iso) ?? -1];
		if (row) row.newErrors++;
	}
	for (const i of input.incidents.filter(isDowntime)) {
		const row = rows[at(i.startedAt) ?? -1];
		if (row) row.incidents++;
		for (const r of rows)
			r.downtimeMinutes += downtimeIn(
				i,
				r.week.from.getTime(),
				r.week.to.getTime(),
				now,
			);
	}
	return rows.map((r) => ({
		...r,
		downtimeMinutes: Math.round(r.downtimeMinutes),
	}));
}

export interface DeliverySummary {
	/** Production deploys that finished (ready or failed). */
	deploys: number;
	perWeek: number;
	/** Share of them that failed, 0–1. */
	failureRate?: number;
	/** Median build time of the successful ones. */
	buildMinutes?: number;
	newErrors: number;
	incidents: number;
	/** Median time from down to up again (resolved outages only). */
	recoveryMinutes?: number;
	downtimeMinutes: number;
}

export function deliverySummary(
	rows: readonly DeliveryWeek[],
	input: DeliveryInput,
	from: Date,
): DeliverySummary {
	const deploys = rows.reduce((n, r) => n + r.deploys, 0);
	const failed = rows.reduce((n, r) => n + r.failed, 0);
	const fullWeeks = rows.filter((r) => !r.partial).length || 1;
	const builds = input.deployments.flatMap((d) =>
		d.state === "ready" &&
		d.durationMs &&
		Date.parse(d.createdAt) >= from.getTime()
			? [d.durationMs / 60_000]
			: [],
	);
	const outages = input.incidents.filter(
		(i) =>
			isDowntime(i) &&
			i.resolvedAt &&
			Date.parse(i.startedAt) >= from.getTime(),
	);
	return {
		deploys,
		perWeek:
			Math.round(
				(rows.filter((r) => !r.partial).reduce((n, r) => n + r.deploys, 0) /
					fullWeeks) *
					10,
			) / 10,
		failureRate: deploys > 0 ? failed / deploys : undefined,
		buildMinutes: median(builds),
		newErrors: rows.reduce((n, r) => n + r.newErrors, 0),
		incidents: rows.reduce((n, r) => n + r.incidents, 0),
		recoveryMinutes: median(
			outages.map(
				(i) =>
					(Date.parse(i.resolvedAt ?? i.startedAt) - Date.parse(i.startedAt)) /
					60_000,
			),
		),
		downtimeMinutes: rows.reduce((n, r) => n + r.downtimeMinutes, 0),
	};
}
