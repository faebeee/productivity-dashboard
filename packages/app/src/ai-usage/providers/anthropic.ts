import type { AiUsageProviderDefinition } from "@dashboard/core/ai-usage";
import { IntegrationFailure } from "@dashboard/core/result";
import { z } from "zod";
import {
	byModel,
	dailySeries,
	requestJson,
	rollingPeriods,
	usageFailure,
	utcDay,
	utcMidnight,
} from "../http";

const ID = "anthropic";
const LABEL = "Claude";
const BASE = "https://api.anthropic.com/v1/organizations/analytics";
/** The analytics API has no data before this. */
const EARLIEST = new Date("2026-01-01T00:00:00Z");
const DAYS = 30;
const MAX_PAGES = 10;

const pageSchema = <T extends z.ZodType>(row: T) =>
	z.object({
		data: z.array(row),
		has_more: z.boolean().optional(),
		next_page: z.string().nullable().optional(),
		data_refreshed_at: z.string().nullable().optional(),
	});

const group = z.object({ model: z.string().nullable().optional() });

const usageRow = z.object({
	starting_at: z.string(),
	group,
	usage: z.object({
		uncached_input_tokens: z.number().default(0),
		cache_creation: z
			.object({
				ephemeral_1h_input_tokens: z.number().default(0),
				ephemeral_5m_input_tokens: z.number().default(0),
			})
			.optional(),
		cache_read_input_tokens: z.number().default(0),
		output_tokens: z.number().default(0),
		requests: z.number().nullable().optional(),
	}),
});

const costRow = z.object({
	starting_at: z.string(),
	group,
	/** `amount` is a decimal string in cents ("41280.000000" = $412.80). */
	cost: z.object({ amount: z.string() }),
});

/** Marks a refused range, so it's retried ending today. */
const RANGE_REFUSED = "range refused";

/** Code execution and other usage without a model. */
const NO_MODEL = "Tools (no model)";

/**
 * A Claude Console organization's API usage, from the Usage and Cost
 * Analytics API (beta). Needs an Admin API key (sk-ant-admin…), which only
 * organizations have; it reads usage, it can't send messages.
 */
export const anthropicUsageProvider: AiUsageProviderDefinition = {
	id: ID,
	label: LABEL,
	description:
		"Tokens, requests and cost of a Claude Console organization, by model and day. Needs an Admin API key (sk-ant-admin…), which only an organization's admins can create.",
	fields: [
		{ key: "apiKey", label: "Admin API key", placeholder: "sk-ant-admin…" },
	],
	help: {
		label: "Create an Admin API key in the Claude Console",
		url: "https://platform.claude.com/settings/admin-keys",
	},
	async fetchUsage(secret, { fetch, now }) {
		const apiKey = secret.apiKey?.trim();
		if (!apiKey)
			throw usageFailure(ID, "not_configured", "Enter an Admin API key.");
		if (!apiKey.startsWith("sk-ant-admin"))
			throw usageFailure(
				ID,
				"unauthorized",
				"This isn't an Admin API key (they start with sk-ant-admin). A regular API key can't read usage.",
			);

		const start = new Date(
			Math.max(utcMidnight(now, 1 - DAYS).getTime(), EARLIEST.getTime()),
		);
		const get = async <T extends z.ZodType>(
			endpoint: "usage" | "cost",
			row: T,
			end: Date,
			onStatus?: Parameters<typeof requestJson>[5],
		) => {
			const rows: z.infer<T>[] = [];
			let refreshedAt: string | null | undefined;
			let page: string | undefined;
			for (let i = 0; i < MAX_PAGES; i++) {
				const params = new URLSearchParams({
					starting_at: start.toISOString(),
					ending_at: end.toISOString(),
					time_bucket_width: "1d",
					"group_by[]": "model",
					order_by: "time",
					order: "asc",
					limit: "1000",
				});
				if (page) params.set("page", page);
				const parsed = pageSchema(row).safeParse(
					await requestJson(
						ID,
						LABEL,
						fetch,
						`${BASE}/${endpoint}?${params}`,
						{
							headers: {
								"x-api-key": apiKey,
								"anthropic-version": "2026-10-21",
								"anthropic-beta": "analytics-usage-cost-2026-08-24",
							},
						},
						onStatus,
					),
				);
				if (!parsed.success)
					throw usageFailure(
						ID,
						"unknown",
						`${LABEL} sent an unexpected ${endpoint} report.`,
					);
				rows.push(...parsed.data.data);
				refreshedAt ??= parsed.data.data_refreshed_at;
				page = parsed.data.next_page ?? undefined;
				if (!parsed.data.has_more || !page) break;
			}
			return { rows, refreshedAt };
		};

		// Buckets are whole UTC days: ending tomorrow at 00:00 includes today.
		// Should the API refuse an end in the future, end at today 00:00.
		let end = utcMidnight(now, 1);
		const usage = await get("usage", usageRow, end, (status) =>
			status === 400 ? usageFailure(ID, "unknown", RANGE_REFUSED) : undefined,
		).catch(async (cause) => {
			if (
				!(cause instanceof IntegrationFailure) ||
				cause.error.message !== RANGE_REFUSED
			)
				throw cause;
			end = utcMidnight(now);
			return get("usage", usageRow, end);
		});
		const [cost] = await Promise.allSettled([get("cost", costRow, end)]);

		const entries = usage.rows.map((r) => {
			const cache = r.usage.cache_creation;
			return {
				day: r.starting_at.slice(0, 10),
				model: r.group.model ?? NO_MODEL,
				requests: r.usage.requests ?? 0,
				// Input as billed: uncached + cache writes + cache reads.
				inputTokens:
					r.usage.uncached_input_tokens +
					(cache?.ephemeral_1h_input_tokens ?? 0) +
					(cache?.ephemeral_5m_input_tokens ?? 0) +
					r.usage.cache_read_input_tokens,
				outputTokens: r.usage.output_tokens,
			};
		});
		const notes = [
			"Everything the organization used, from any app or key, not only this app. Days are UTC; usage appears with a delay of a few hours.",
		];
		if (cost.status === "fulfilled")
			entries.push(
				...cost.value.rows.map((r) => ({
					day: r.starting_at.slice(0, 10),
					model: r.group.model ?? NO_MODEL,
					requests: 0,
					inputTokens: 0,
					outputTokens: 0,
					costUsd: Number.parseFloat(r.cost.amount) / 100 || 0,
				})),
			);
		else notes.push("Cost isn't available for this key, only tokens.");

		const days = dailySeries(entries, now, DAYS);
		const firstDay = utcDay(start);
		const refreshedAt = usage.refreshedAt;
		return {
			periods: rollingPeriods(days),
			days,
			models: byModel(entries.filter((e) => e.day >= firstDay)),
			modelsPeriod: "Last 30 days",
			limits: [],
			notes,
			dataAsOf: refreshedAt ? new Date(refreshedAt) : undefined,
		};
	},
};
