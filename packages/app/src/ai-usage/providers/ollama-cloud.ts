import type {
	AiUsageLimit,
	AiUsageProviderDefinition,
	AiUsageTotals,
} from "@dashboard/core/ai-usage";
import { z } from "zod";
import {
	byModel,
	dailySeries,
	requestJson,
	rollingPeriods,
	usageFailure,
} from "../http";

const ID = "ollama-cloud";
const LABEL = "Ollama Cloud";
const DAYS = 30;

const metrics = {
	request_count: z.number().default(0),
	usage_usd: z.number().optional(),
	input_tokens: z.number().optional(),
	output_tokens: z.number().optional(),
};
const groupSchema = z.object({ model: z.string(), ...metrics });
const usageSchema = z.object({
	buckets: z.array(
		z.object({
			from: z.string(),
			...metrics,
			groups: z.array(groupSchema).optional(),
			remainder: z.object(metrics).optional(),
		}),
	),
});

const resetSchema = z.object({
	remaining_percent: z.number(),
	resets_at: z.string(),
});
const balanceSchema = z.object({
	included: z.union([
		z.object({
			balance_usd: z.number(),
			allowance_usd: z.number(),
			period: z.object({ until: z.string() }),
		}),
		z.object({ session: resetSchema, weekly: resetSchema }),
	]),
	purchased: z.object({ balance_usd: z.number() }).optional(),
});

const totalsOf = (m: {
	request_count: number;
	usage_usd?: number;
	input_tokens?: number;
	output_tokens?: number;
}): AiUsageTotals => ({
	requests: m.request_count,
	costUsd: m.usage_usd,
	inputTokens: m.input_tokens,
	outputTokens: m.output_tokens,
});

/** Pure: the plan's credits or (legacy plans) session and weekly limits. */
export function ollamaLimits(
	balance: z.infer<typeof balanceSchema>,
): AiUsageLimit[] {
	const { included, purchased } = balance;
	const limits: AiUsageLimit[] =
		"session" in included
			? [
					{
						label: "Session limit",
						unit: "percent",
						remaining: included.session.remaining_percent,
						total: 100,
						resetsAt: new Date(included.session.resets_at),
					},
					{
						label: "Weekly limit",
						unit: "percent",
						remaining: included.weekly.remaining_percent,
						total: 100,
						resetsAt: new Date(included.weekly.resets_at),
					},
				]
			: [
					{
						label: "Included credits",
						unit: "usd",
						remaining: included.balance_usd,
						total: included.allowance_usd,
						resetsAt: new Date(included.period.until),
					},
				];
	if (purchased && purchased.balance_usd > 0)
		limits.push({
			label: "Purchased credits",
			unit: "usd",
			remaining: purchased.balance_usd,
		});
	return limits;
}

/** Ollama's hosted models: usage and the plan's balance, with an API key. */
export const ollamaCloudUsageProvider: AiUsageProviderDefinition = {
	id: ID,
	label: LABEL,
	description:
		"Requests, tokens and their value on your Ollama Cloud plan, by model and day, and the credits left. Models you run locally aren't counted: Ollama has no usage for them.",
	fields: [{ key: "apiKey", label: "API key" }],
	help: {
		label: "Create a key on ollama.com",
		url: "https://ollama.com/settings/keys",
	},
	async fetchUsage(secret, { fetch, now }) {
		const apiKey = secret.apiKey?.trim();
		if (!apiKey) throw usageFailure(ID, "not_configured", "Enter an API key.");
		const headers = { Authorization: `Bearer ${apiKey}` };
		const [usageBody, balanceBody] = await Promise.allSettled([
			requestJson(
				ID,
				LABEL,
				fetch,
				"https://ollama.com/api/usage?range=30d&group_by=model",
				{ headers },
			),
			requestJson(ID, LABEL, fetch, "https://ollama.com/api/balance", {
				headers,
			}),
		]);
		if (usageBody.status === "rejected") throw usageBody.reason;
		const usage = usageSchema.safeParse(usageBody.value);
		if (!usage.success)
			throw usageFailure(
				ID,
				"unknown",
				`${LABEL} sent an unexpected usage report.`,
			);

		const buckets = usage.data.buckets.map((b) => ({
			...b,
			day: b.from.slice(0, 10),
		}));
		const days = dailySeries(
			buckets.map((b) => ({ day: b.day, ...totalsOf(b) })),
			now,
			DAYS,
		);
		const firstDay = days[0]?.day ?? "";
		const recent = buckets.filter((b) => b.day >= firstDay);
		const models = byModel(
			recent.flatMap((b) => [
				...(b.groups ?? []).map((g) => ({ model: g.model, ...totalsOf(g) })),
				...(b.remainder
					? [{ model: "Other models", ...totalsOf(b.remainder) }]
					: []),
			]),
		);

		const notes = [
			"Days are UTC. Cost is what the usage is worth, including what your plan covers.",
		];
		let limits: AiUsageLimit[] = [];
		if (balanceBody.status === "fulfilled") {
			const balance = balanceSchema.safeParse(balanceBody.value);
			if (balance.success) limits = ollamaLimits(balance.data);
			else notes.push("The plan's balance couldn't be read.");
		} else notes.push("The plan's balance couldn't be read.");

		return {
			periods: rollingPeriods(days),
			days,
			models,
			modelsPeriod: "Last 30 days",
			limits,
			notes,
		};
	},
};
