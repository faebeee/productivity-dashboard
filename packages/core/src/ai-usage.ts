/**
 * The AI usage port: one adapter per provider account type (a Claude
 * organization, Ollama Cloud, GitHub Copilot) that reads what the account
 * used from the provider's own usage API. Independent of the LLM port: it
 * reports everything the account did, not only this app's requests.
 *
 * Adapters throw `IntegrationFailure` (see result.ts), like integrations.
 */

/** Any of these may be missing: not every provider reports every number. */
export interface AiUsageTotals {
	requests?: number;
	inputTokens?: number;
	outputTokens?: number;
	/** What the usage is worth in USD, as the provider reports it. */
	costUsd?: number;
}

export interface AiUsagePeriod extends AiUsageTotals {
	/** "today", "7d", "30d", "month"… stable, for keys. */
	id: string;
	/** "Today (UTC)", "Last 7 days", "December"… */
	label: string;
}

/** An allowance or balance and how much is left. */
export interface AiUsageLimit {
	label: string;
	unit: "usd" | "percent";
	remaining: number;
	/** The full allowance, when known. */
	total?: number;
	resetsAt?: Date;
}

export interface AiUsageReport {
	/** Shortest first, e.g. today, last 7 days, last 30 days. */
	periods: AiUsagePeriod[];
	/** One entry per UTC day, oldest first, for a chart. Absent when the API has no daily data. */
	days?: (AiUsageTotals & { day: string })[];
	/** Per model over `modelsPeriod`, biggest first. */
	models: (AiUsageTotals & { model: string })[];
	modelsPeriod: string;
	limits: AiUsageLimit[];
	/** Things to know about these numbers ("Usage appears with a few hours' delay"). */
	notes: string[];
	/** Usage after this time may still be missing. */
	dataAsOf?: Date;
}

export interface AiUsageField {
	/** Key in the stored secret ("apiKey"). */
	key: string;
	label: string;
	placeholder?: string;
}

export interface AiUsageProviderDefinition {
	/** Stable id, stored with each account ("anthropic"). */
	id: string;
	label: string;
	/** One or two lines: what is shown and what is needed. */
	description: string;
	/** What to enter; every field is secret. */
	fields: readonly AiUsageField[];
	/** Where to create the credential. */
	help: { label: string; url: string };
	/** Reads the account's usage. `now` decides "today". */
	fetchUsage(
		secret: Readonly<Record<string, string>>,
		context: { fetch: typeof fetch; now: Date },
	): Promise<AiUsageReport>;
}

/** Error source of a usage provider ("ai-usage:anthropic"). */
export const aiUsageErrorSource = (providerId: string) =>
	`ai-usage:${providerId}`;
