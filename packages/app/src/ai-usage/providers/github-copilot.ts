import type {
	AiUsageProviderDefinition,
	AiUsageTotals,
} from "@dashboard/core/ai-usage";
import { z } from "zod";
import { byModel, requestJson, sumTotals, usageFailure } from "../http";

const ID = "github-copilot";
const LABEL = "GitHub Copilot";
const API = "https://api.github.com";

const userSchema = z.object({ login: z.string() });
const reportSchema = z.object({
	usageItems: z.array(
		z.object({
			model: z.string(),
			grossQuantity: z.number(),
			discountQuantity: z.number().default(0),
			netQuantity: z.number().default(0),
			netAmount: z.number().default(0),
		}),
	),
});
type Item = z.infer<typeof reportSchema>["usageItems"][number];

const totalsOf = (item: Item): AiUsageTotals => ({
	requests: item.grossQuantity,
	costUsd: item.netAmount,
});

const monthName = (now: Date) =>
	new Intl.DateTimeFormat("en", { month: "long", timeZone: "UTC" }).format(now);

/** Pure: "12.5" → shown as is, 12.0 → "12". */
const amount = (n: number) => String(Math.round(n * 10) / 10);

/**
 * Premium requests of a Copilot plan you pay for yourself, from GitHub's
 * billing API. Needs a classic personal access token: the billing
 * endpoints don't take fine-grained tokens.
 */
export const githubCopilotUsageProvider: AiUsageProviderDefinition = {
	id: ID,
	label: LABEL,
	description:
		"Premium requests of your own Copilot plan this month and today, by model: how many your plan included and what was billed. A seat from an organization is billed to it and isn't shown.",
	fields: [
		{
			key: "token",
			label: "Personal access token (classic)",
			placeholder: "ghp_…",
		},
	],
	help: {
		label: "Create a classic token on github.com",
		url: "https://github.com/settings/tokens/new?description=AI%20usage&scopes=user",
	},
	async fetchUsage(secret, { fetch, now }) {
		const token = secret.token?.trim();
		if (!token) throw usageFailure(ID, "not_configured", "Enter a token.");
		const headers = {
			Accept: "application/vnd.github+json",
			Authorization: `Bearer ${token}`,
		};
		const user = userSchema.safeParse(
			await requestJson(ID, LABEL, fetch, `${API}/user`, {
				headers: { ...headers, "X-GitHub-Api-Version": "2022-11-28" },
			}),
		);
		if (!user.success)
			throw usageFailure(
				ID,
				"unknown",
				`${LABEL} didn't say who the token belongs to.`,
			);
		const { login } = user.data;

		const report = async (day?: number) => {
			const params = new URLSearchParams({
				year: String(now.getUTCFullYear()),
				month: String(now.getUTCMonth() + 1),
			});
			if (day) params.set("day", String(day));
			const body = await requestJson(
				ID,
				LABEL,
				fetch,
				`${API}/users/${encodeURIComponent(login)}/settings/billing/premium_request/usage?${params}`,
				{ headers: { ...headers, "X-GitHub-Api-Version": "2026-03-10" } },
				(status) => {
					if (status === 404)
						return usageFailure(
							ID,
							"unknown",
							`GitHub has no Copilot billing for ${login}. A Copilot seat from an organization is billed to the organization, and its usage isn't available to you here.`,
						);
					if (status === 403)
						return usageFailure(
							ID,
							"unauthorized",
							"GitHub didn't allow this token to read billing. Use a classic personal access token with the user scope (fine-grained tokens can't read billing).",
						);
					return undefined;
				},
			);
			const parsed = reportSchema.safeParse(body);
			if (!parsed.success)
				throw usageFailure(
					ID,
					"unknown",
					`${LABEL} sent an unexpected usage report.`,
				);
			return parsed.data.usageItems;
		};
		const [month, today] = await Promise.all([
			report(),
			report(now.getUTCDate()),
		]);

		const included = month.reduce((sum, i) => sum + i.discountQuantity, 0);
		const billed = month.reduce((sum, i) => sum + i.netQuantity, 0);
		const notes = [
			`Premium requests: a model with a multiplier counts more than once per request. Days and months are UTC. Account: ${login}.`,
		];
		if (month.length > 0)
			notes.push(
				`${monthName(now)}: ${amount(included)} included in your plan, ${amount(billed)} billed.`,
			);
		return {
			periods: [
				{
					id: "today",
					label: "Today (UTC)",
					...sumTotals(today.map(totalsOf)),
				},
				{
					id: "month",
					label: monthName(now),
					...sumTotals(month.map(totalsOf)),
				},
			].map((p) => ({ requests: 0, ...p })),
			models: byModel(month.map((i) => ({ model: i.model, ...totalsOf(i) }))),
			modelsPeriod: monthName(now),
			limits: [],
			notes,
		};
	},
};
