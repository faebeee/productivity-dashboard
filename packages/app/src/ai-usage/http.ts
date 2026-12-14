import {
	type AiUsageTotals,
	aiUsageErrorSource,
} from "@dashboard/core/ai-usage";
import {
	type IntegrationErrorKind,
	IntegrationFailure,
} from "@dashboard/core/result";

export const usageFailure = (
	providerId: string,
	kind: IntegrationErrorKind,
	message: string,
	retryAfter?: number,
) =>
	new IntegrationFailure({
		kind,
		message,
		integrationId: aiUsageErrorSource(providerId),
		...(retryAfter ? { retryAfter } : {}),
	});

/** Pure: the most useful line of an error body (`{"error": …}`, `{"message": …}` or text). */
export function errorDetail(text: string): string {
	try {
		const body = JSON.parse(text) as Record<string, unknown>;
		const error = body.error;
		const message =
			typeof error === "string"
				? error
				: typeof (error as { message?: unknown })?.message === "string"
					? (error as { message: string }).message
					: typeof body.message === "string"
						? body.message
						: "";
		if (message) return message.slice(0, 200);
	} catch {
		// not JSON
	}
	return text.trim().slice(0, 200);
}

/**
 * GET (or `init`) a JSON API; a failure becomes an `IntegrationFailure`:
 * 401/403 unauthorized, 429 rate limited (with Retry-After), the rest
 * unknown with the provider's message. `status` is on the failure's message
 * only; callers that need to branch on it pass `onStatus`.
 */
export async function requestJson(
	providerId: string,
	label: string,
	fetch: typeof globalThis.fetch,
	url: string,
	init: RequestInit = {},
	onStatus?: (status: number, detail: string) => IntegrationFailure | undefined,
): Promise<unknown> {
	let response: Response;
	try {
		response = await fetch(url, init);
	} catch (cause) {
		if (init.signal?.aborted) throw cause;
		throw usageFailure(providerId, "network", `Could not reach ${label}.`);
	}
	if (!response.ok) {
		const detail = errorDetail(await response.text().catch(() => ""));
		const custom = onStatus?.(response.status, detail);
		if (custom) throw custom;
		const suffix = detail ? `: ${detail}` : "";
		if (response.status === 401 || response.status === 403)
			throw usageFailure(
				providerId,
				"unauthorized",
				`${label} rejected the key (${response.status})${suffix}`,
			);
		if (response.status === 429) {
			const retryAfter = Number(response.headers.get("retry-after")) || 60;
			throw usageFailure(
				providerId,
				"rate_limited",
				`${label} is rate limiting usage requests. Try again in ${retryAfter} s.`,
				retryAfter,
			);
		}
		throw usageFailure(
			providerId,
			"unknown",
			`${label} answered ${response.status}${suffix}`,
		);
	}
	try {
		return await response.json();
	} catch {
		throw usageFailure(
			providerId,
			"unknown",
			`${label} sent an unreadable answer.`,
		);
	}
}

const DAY_MS = 86_400_000;

/** Pure: "YYYY-MM-DD" of a moment in UTC. */
export const utcDay = (date: Date) => date.toISOString().slice(0, 10);

/** Pure: 00:00 UTC of the day `days` after (or before) `date`'s UTC day. */
export function utcMidnight(date: Date, days = 0): Date {
	const midnight = Date.UTC(
		date.getUTCFullYear(),
		date.getUTCMonth(),
		date.getUTCDate(),
	);
	return new Date(midnight + days * DAY_MS);
}

/** Pure: sums totals; a field stays undefined only if it is in none of them. */
export function sumTotals(list: readonly AiUsageTotals[]): AiUsageTotals {
	const sum: AiUsageTotals = {};
	for (const totals of list)
		for (const key of [
			"requests",
			"inputTokens",
			"outputTokens",
			"costUsd",
		] as const) {
			const value = totals[key];
			if (value !== undefined) sum[key] = (sum[key] ?? 0) + value;
		}
	return sum;
}

/**
 * Pure: `count` UTC days ending today, oldest first, each with the totals
 * of its entries (none: zero requests). Entries outside are ignored.
 */
export function dailySeries(
	entries: readonly (AiUsageTotals & { day: string })[],
	now: Date,
	count: number,
): (AiUsageTotals & { day: string })[] {
	const byDay = new Map<string, AiUsageTotals[]>();
	for (const entry of entries)
		byDay.set(entry.day, [...(byDay.get(entry.day) ?? []), entry]);
	return Array.from({ length: count }, (_, i) => {
		const day = utcDay(utcMidnight(now, i - count + 1));
		return { day, requests: 0, ...sumTotals(byDay.get(day) ?? []) };
	});
}

/** Pure: today, the last 7 and the last 30 days from a daily series ending today. */
export function rollingPeriods(
	days: readonly (AiUsageTotals & { day: string })[],
) {
	return [
		{ id: "today", label: "Today (UTC)", ...sumTotals(days.slice(-1)) },
		{ id: "7d", label: "Last 7 days", ...sumTotals(days.slice(-7)) },
		{ id: "30d", label: "Last 30 days", ...sumTotals(days.slice(-30)) },
	];
}

/** Pure: per-model totals, biggest cost first (then tokens, then requests). */
export function byModel(
	entries: readonly (AiUsageTotals & { model: string })[],
): (AiUsageTotals & { model: string })[] {
	const models = new Map<string, AiUsageTotals[]>();
	for (const entry of entries)
		models.set(entry.model, [...(models.get(entry.model) ?? []), entry]);
	const size = (t: AiUsageTotals) => [
		t.costUsd ?? 0,
		(t.inputTokens ?? 0) + (t.outputTokens ?? 0),
		t.requests ?? 0,
	];
	return [...models.entries()]
		.map(([model, list]) => ({ model, ...sumTotals(list) }))
		.sort((a, b) => {
			const [x, y] = [size(a), size(b)];
			for (let i = 0; i < x.length; i++)
				if (x[i] !== y[i]) return (y[i] ?? 0) - (x[i] ?? 0);
			return a.model.localeCompare(b.model);
		});
}
