import { IntegrationFailure } from "@dashboard/core/result";
import { describe, expect, it } from "vitest";
import { dailySeries, errorDetail, rollingPeriods } from "./http";
import { anthropicUsageProvider } from "./providers/anthropic";
import { githubCopilotUsageProvider } from "./providers/github-copilot";
import {
	ollamaCloudUsageProvider,
	ollamaLimits,
} from "./providers/ollama-cloud";
import { aiUsageProviders } from "./registry";

const now = new Date("2026-12-14T15:30:00Z");

const json = (
	body: unknown,
	status = 200,
	headers: Record<string, string> = {},
) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json", ...headers },
	});

function stub(route: (url: URL, init?: RequestInit) => Response) {
	const calls: { url: URL; init?: RequestInit }[] = [];
	const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = new URL(String(input));
		calls.push({ url, init });
		return route(url, init);
	}) as typeof globalThis.fetch;
	return { fetch, calls };
}

async function failure(promise: Promise<unknown>) {
	const cause = await promise.then(
		() => undefined,
		(e: unknown) => e,
	);
	expect(cause).toBeInstanceOf(IntegrationFailure);
	return (cause as IntegrationFailure).error;
}

describe("registry", () => {
	it("has unique ids and at least one field per provider", () => {
		const ids = aiUsageProviders.map((p) => p.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const p of aiUsageProviders)
			expect(p.fields.length).toBeGreaterThan(0);
	});
});

describe("helpers", () => {
	it("fills missing days and sums periods", () => {
		const days = dailySeries(
			[
				{ day: "2026-12-14", requests: 2, costUsd: 1 },
				{ day: "2026-12-14", requests: 1 },
				{ day: "2026-12-08", requests: 4 },
				{ day: "2026-12-01", requests: 100 }, // outside 7 days
			],
			now,
			30,
		);
		expect(days).toHaveLength(30);
		expect(days.at(-1)).toEqual({ day: "2026-12-14", requests: 3, costUsd: 1 });
		expect(days[0]?.day).toBe("2026-11-15");
		const [today, week, month] = rollingPeriods(days);
		expect([today?.requests, week?.requests, month?.requests]).toEqual([
			3, 7, 107,
		]);
	});

	it("reads providers' error messages", () => {
		expect(errorDetail('{"error":"bad key"}')).toBe("bad key");
		expect(errorDetail('{"error":{"type":"x","message":"nope"}}')).toBe("nope");
		expect(errorDetail('{"message":"Bad credentials"}')).toBe(
			"Bad credentials",
		);
		expect(errorDetail("plain")).toBe("plain");
	});
});

describe("Claude", () => {
	const usageRow = (day: string, model: string | null, requests: number) => ({
		starting_at: `${day}T00:00:00Z`,
		ending_at: "x",
		group: { model },
		usage: {
			uncached_input_tokens: 100,
			cache_creation: {
				ephemeral_1h_input_tokens: 0,
				ephemeral_5m_input_tokens: 10,
			},
			cache_read_input_tokens: 90,
			output_tokens: 50,
			total_tokens: 250,
			requests,
		},
	});
	const costRow = (day: string, model: string, cents: string) => ({
		starting_at: `${day}T00:00:00Z`,
		group: { model },
		cost: { currency: "USD", amount: cents, list_amount: cents, requests: 1 },
	});

	it("reads 30 UTC days of usage and cost by model, paging", async () => {
		const { fetch, calls } = stub((url) => {
			if (url.pathname.endsWith("/usage"))
				return url.searchParams.get("page")
					? json({
							data: [usageRow("2026-12-14", "claude-opus-5-5", 3)],
							has_more: false,
							next_page: null,
						})
					: json({
							data: [
								usageRow("2026-12-10", "claude-haiku-5-5", 10),
								usageRow("2026-12-14", null, 1),
							],
							has_more: true,
							next_page: "p2",
							data_refreshed_at: "2026-12-14T12:00:00Z",
						});
			return json({
				data: [costRow("2026-12-14", "claude-opus-5-5", "1250.000000")],
				has_more: false,
			});
		});
		const report = await anthropicUsageProvider.fetchUsage(
			{ apiKey: "sk-ant-admin01-x" },
			{ fetch, now },
		);

		const first = calls[0];
		expect(first?.url.searchParams.get("starting_at")).toBe(
			"2026-11-15T00:00:00.000Z",
		);
		expect(first?.url.searchParams.get("ending_at")).toBe(
			"2026-12-15T00:00:00.000Z",
		);
		expect(first?.url.searchParams.get("group_by[]")).toBe("model");
		expect(new Headers(first?.init?.headers).get("x-api-key")).toBe(
			"sk-ant-admin01-x",
		);
		expect(new Headers(first?.init?.headers).get("anthropic-beta")).toBe(
			"analytics-usage-cost-2026-08-24",
		);
		expect(calls[1]?.url.searchParams.get("page")).toBe("p2");

		expect(report.periods[0]).toMatchObject({
			id: "today",
			requests: 4,
			inputTokens: 400,
			outputTokens: 100,
			costUsd: 12.5,
		});
		expect(report.periods[1]?.requests).toBe(14);
		expect(report.models.map((m) => m.model)).toEqual([
			"claude-opus-5-5",
			"claude-haiku-5-5",
			"Tools (no model)",
		]);
		expect(report.dataAsOf).toEqual(new Date("2026-12-14T12:00:00Z"));
	});

	it("ends today when a range into tomorrow is refused", async () => {
		const { fetch, calls } = stub((url) =>
			url.searchParams.get("ending_at")?.startsWith("2026-12-15")
				? json({ error: { message: "ending_at in the future" } }, 400)
				: json({ data: [], has_more: false }),
		);
		const report = await anthropicUsageProvider.fetchUsage(
			{ apiKey: "sk-ant-admin01-x" },
			{ fetch, now },
		);
		expect(calls.map((c) => c.url.searchParams.get("ending_at"))).toEqual([
			"2026-12-15T00:00:00.000Z",
			"2026-12-14T00:00:00.000Z",
			"2026-12-14T00:00:00.000Z",
		]);
		expect(report.periods[0]?.requests).toBe(0);
	});

	it("keeps tokens when cost is refused, and needs an admin key", async () => {
		const { fetch } = stub((url) =>
			url.pathname.endsWith("/cost")
				? json({ error: { message: "no" } }, 403)
				: json({ data: [usageRow("2026-12-14", "m", 1)], has_more: false }),
		);
		const report = await anthropicUsageProvider.fetchUsage(
			{ apiKey: "sk-ant-admin01-x" },
			{ fetch, now },
		);
		expect(report.periods[0]?.costUsd).toBeUndefined();
		expect(report.notes.join()).toContain("Cost isn't available");

		expect(
			(
				await failure(
					anthropicUsageProvider.fetchUsage(
						{ apiKey: "sk-ant-api03-x" },
						{ fetch, now },
					),
				)
			).kind,
		).toBe("unauthorized");
	});
});

describe("Ollama Cloud", () => {
	const bucket = (day: string, requests: number, groups = true) => ({
		from: `${day}T00:00:00Z`,
		until: "x",
		request_count: requests,
		usage_usd: requests / 100,
		input_tokens: requests * 1000,
		cached_input_tokens: 0,
		output_tokens: requests * 100,
		...(groups
			? {
					groups: [
						{
							model: "gpt-oss:120b",
							request_count: requests,
							usage_usd: requests / 100,
						},
					],
				}
			: {}),
	});

	it("reads daily usage by model and the plan's credits", async () => {
		const { fetch, calls } = stub((url) =>
			url.pathname === "/api/usage"
				? json({
						range: "30d",
						buckets: [
							bucket("2026-11-14", 50, false), // 31st day: outside
							bucket("2026-12-13", 2),
							{ ...bucket("2026-12-14", 3), partial: true },
						],
					})
				: json({
						included: {
							balance_usd: 72.5,
							allowance_usd: 100,
							period: { from: "x", until: "2027-01-01T00:00:00Z" },
						},
						purchased: { balance_usd: 25 },
					}),
		);
		const report = await ollamaCloudUsageProvider.fetchUsage(
			{ apiKey: "k" },
			{ fetch, now },
		);
		expect(calls[0]?.url.search).toBe("?range=30d&group_by=model");
		expect(new Headers(calls[0]?.init?.headers).get("Authorization")).toBe(
			"Bearer k",
		);
		expect(report.periods.map((p) => p.requests)).toEqual([3, 5, 5]);
		expect(report.periods[0]).toMatchObject({
			costUsd: 0.03,
			inputTokens: 3000,
			outputTokens: 300,
		});
		expect(report.models).toEqual([
			{ model: "gpt-oss:120b", requests: 5, costUsd: 0.05 },
		]);
		expect(report.limits).toEqual([
			{
				label: "Included credits",
				unit: "usd",
				remaining: 72.5,
				total: 100,
				resetsAt: new Date("2027-01-01T00:00:00Z"),
			},
			{ label: "Purchased credits", unit: "usd", remaining: 25 },
		]);
	});

	it("shows legacy session and weekly limits", () => {
		const limits = ollamaLimits({
			included: {
				session: { remaining_percent: 75, resets_at: "2026-12-14T20:00:00Z" },
				weekly: { remaining_percent: 40, resets_at: "2026-12-21T00:00:00Z" },
			},
			purchased: { balance_usd: 0 },
		});
		expect(limits.map((l) => [l.label, l.remaining, l.unit])).toEqual([
			["Session limit", 75, "percent"],
			["Weekly limit", 40, "percent"],
		]);
	});

	it("still shows usage when the balance fails, and reports rate limits", async () => {
		const { fetch } = stub((url) =>
			url.pathname === "/api/usage"
				? json({ buckets: [] })
				: json({ error: "down" }, 503),
		);
		const report = await ollamaCloudUsageProvider.fetchUsage(
			{ apiKey: "k" },
			{ fetch, now },
		);
		expect(report.limits).toEqual([]);
		expect(report.notes.join()).toContain("balance couldn't be read");

		const limited = stub(() =>
			json({ error: "slow" }, 429, { "retry-after": "30" }),
		);
		expect(
			await failure(
				ollamaCloudUsageProvider.fetchUsage(
					{ apiKey: "k" },
					{ fetch: limited.fetch, now },
				),
			),
		).toMatchObject({
			kind: "rate_limited",
			retryAfter: 30,
			integrationId: "ai-usage:ollama-cloud",
		});
	});
});

describe("GitHub Copilot", () => {
	const item = (model: string, gross: number, net: number) => ({
		product: "copilot",
		sku: "copilot_premium_request",
		model,
		unitType: "requests",
		pricePerUnit: 0.04,
		grossQuantity: gross,
		grossAmount: gross * 0.04,
		discountQuantity: gross - net,
		discountAmount: (gross - net) * 0.04,
		netQuantity: net,
		netAmount: net * 0.04,
	});

	it("reads this month's and today's premium requests of the token's user", async () => {
		const { fetch, calls } = stub((url) => {
			if (url.pathname === "/user") return json({ login: "octo" });
			return json({
				timePeriod: { year: 2026, month: 12 },
				user: "octo",
				usageItems: url.searchParams.get("day")
					? [item("Claude Opus 5.5", 6, 0)]
					: [item("Claude Opus 5.5", 280, 30), item("GPT-5", 40, 0)],
			});
		});
		const report = await githubCopilotUsageProvider.fetchUsage(
			{ token: "ghp_x" },
			{ fetch, now },
		);
		const billing = calls.filter((c) =>
			c.url.pathname.includes("/settings/billing/"),
		);
		expect(
			billing.map((c) => `${c.url.pathname}${c.url.search}`).sort(),
		).toEqual([
			"/users/octo/settings/billing/premium_request/usage?year=2026&month=12",
			"/users/octo/settings/billing/premium_request/usage?year=2026&month=12&day=14",
		]);
		expect(new Headers(billing[0]?.init?.headers).get("Authorization")).toBe(
			"Bearer ghp_x",
		);
		expect(report.periods.map((p) => [p.label, p.requests])).toEqual([
			["Today (UTC)", 6],
			["December", 320],
		]);
		expect(report.periods[1]?.costUsd).toBeCloseTo(1.2);
		expect(report.models.map((m) => m.model)).toEqual([
			"Claude Opus 5.5",
			"GPT-5",
		]);
		expect(report.notes.join(" ")).toContain(
			"290 included in your plan, 30 billed",
		);
	});

	it("explains an organization seat and a token without billing access", async () => {
		const noPlan = stub((url) =>
			url.pathname === "/user"
				? json({ login: "octo" })
				: json({ message: "Not Found" }, 404),
		);
		expect(
			(
				await failure(
					githubCopilotUsageProvider.fetchUsage(
						{ token: "t" },
						{ fetch: noPlan.fetch, now },
					),
				)
			).message,
		).toContain("billed to the organization");

		const forbidden = stub((url) =>
			url.pathname === "/user"
				? json({ login: "octo" })
				: json({ message: "Forbidden" }, 403),
		);
		const error = await failure(
			githubCopilotUsageProvider.fetchUsage(
				{ token: "t" },
				{ fetch: forbidden.fetch, now },
			),
		);
		expect(error.kind).toBe("unauthorized");
		expect(error.message).toContain("classic");
	});
});
