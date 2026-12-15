import { z } from "zod";

/**
 * Only the fields the app uses. A monitor carries more (HTTP credentials,
 * headers, its own API key), which is dropped here and never kept apart
 * from the encrypted HTTP cache.
 */

/** ISO string, or a Unix time in seconds or milliseconds. */
const timestamp = z.union([z.string(), z.number()]);

export const monitorSchema = z.object({
	id: z.number(),
	friendlyName: z.string(),
	url: z.string().nullish(),
	type: z.string().nullish(),
	/** PAUSED, STARTED (no result yet), UP, LOOKS_DOWN (confirming) or DOWN. */
	status: z.string(),
	tags: z.array(z.object({ name: z.string() })).nullish(),
	lastIncident: z
		.object({
			id: z.string(),
			reason: z.string().nullish(),
			startedAt: timestamp.nullish(),
		})
		.nullish(),
	lastDayUptimes: z
		.object({
			histogram: z.array(
				z.object({ timestamp: z.number(), uptime: z.number() }),
			),
		})
		.nullish(),
	sslExpiryDateTime: timestamp.nullish(),
});

export type ApiMonitor = z.infer<typeof monitorSchema>;

export const monitorPageSchema = z.object({
	data: z.array(monitorSchema),
	nextLink: z.string().nullish(),
});

export const incidentSchema = z.object({
	id: z.string(),
	/** Downtime, SlowResponse or VisualChange. */
	type: z.string().nullish(),
	reason: z.string().nullish(),
	monitor: z.object({ id: z.number(), friendlyName: z.string().nullish() }),
	startedAt: timestamp,
	/** Null while the incident is ongoing. */
	resolvedAt: timestamp.nullish(),
});

export type ApiIncident = z.infer<typeof incidentSchema>;

export const incidentPageSchema = z.object({
	data: z.array(incidentSchema),
	nextLink: z.string().nullish(),
});

export const userSchema = z.object({
	email: z.string(),
	fullName: z.string().nullish(),
	monitorsCount: z.number().nullish(),
	monitorLimit: z.number().nullish(),
	activeSubscription: z.object({ plan: z.string() }).nullish(),
});
