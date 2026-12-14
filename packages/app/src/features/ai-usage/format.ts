import type { AiUsageLimit, AiUsageTotals } from "@dashboard/core/ai-usage";

/** 950 → "950", 12_400 → "12.4k", 3_000_000 → "3M". */
export function formatTokens(n: number): string {
	if (n < 1000) return String(Math.round(n));
	if (n < 1_000_000) return `${trim(n / 1000)}k`;
	if (n < 1_000_000_000) return `${trim(n / 1_000_000)}M`;
	return `${trim(n / 1_000_000_000)}B`;
}

const trim = (n: number) =>
	n >= 100 ? String(Math.round(n)) : n.toFixed(1).replace(/\.0$/, "");

/** $0.004 → "<$0.01", 12.5 → "$12.50", 1234 → "$1,234". */
export function formatUsd(n: number): string {
	if (n > 0 && n < 0.01) return "<$0.01";
	return new Intl.NumberFormat("en-US", {
		style: "currency",
		currency: "USD",
		maximumFractionDigits: n >= 1000 ? 0 : 2,
		minimumFractionDigits: n >= 1000 ? 0 : 2,
	}).format(n);
}

/** Requests may be fractional (Copilot's premium request multipliers). */
export const formatRequests = (n: number) =>
	(Math.round(n * 10) / 10).toLocaleString();

/** Pure: input + output, or undefined when the provider reports neither. */
export const tokensOf = (t: AiUsageTotals) =>
	t.inputTokens === undefined && t.outputTokens === undefined
		? undefined
		: (t.inputTokens ?? 0) + (t.outputTokens ?? 0);

/** Pure: which metrics a report has at all, in the order to offer them. */
export function availableMetrics(
	list: readonly AiUsageTotals[],
): ("cost" | "tokens" | "requests")[] {
	const has = (pick: (t: AiUsageTotals) => number | undefined) =>
		list.some((t) => pick(t) !== undefined);
	return [
		...(has((t) => t.costUsd) ? (["cost"] as const) : []),
		...(has(tokensOf) ? (["tokens"] as const) : []),
		...(has((t) => t.requests) ? (["requests"] as const) : []),
	];
}

/** "$72.50 of $100 left", "40% left". */
export function describeLimit(limit: AiUsageLimit): string {
	if (limit.unit === "percent") return `${Math.round(limit.remaining)}% left`;
	return limit.total === undefined
		? `${formatUsd(limit.remaining)} left`
		: `${formatUsd(limit.remaining)} of ${formatUsd(limit.total)} left`;
}
