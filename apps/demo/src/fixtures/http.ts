import { random, randomInt, utcDayStart } from "./random";

/**
 * Canned answers for the APIs the webview calls itself: the AI providers
 * (a local Ollama answers every AI feature) and the usage APIs of the AI
 * usage page. Anything else gets a 404, as from a real server.
 */
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "content-type": "application/json" },
	});

/** The model's value from a per-model list. */
const pick = (values: readonly number[], index: number) => values[index] ?? 0;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const demoFetch: typeof fetch = async (input, init) => {
	const request = new Request(input, init);
	const url = new URL(request.url);
	// Long enough to see loading states, short enough not to wait.
	await delay(250);
	const route = `${url.host}${url.pathname}`;

	if (route === "127.0.0.1:11434/api/chat")
		return json(chatAnswer(await request.json().catch(() => ({}))));
	if (route === "ollama.com/api/usage") return json(ollamaUsage(new Date()));
	if (route === "ollama.com/api/balance")
		return json(ollamaBalance(new Date()));
	if (route === "api.anthropic.com/v1/organizations/analytics/usage")
		return json(claudeRows(new Date(), "usage"));
	if (route === "api.anthropic.com/v1/organizations/analytics/cost")
		return json(claudeRows(new Date(), "cost"));
	if (route === "api.github.com/user") return json({ login: "demo-user" });
	if (
		/^api\.github\.com\/users\/[^/]+\/settings\/billing\/premium_request\/usage$/.test(
			route,
		)
	)
		return json(copilotUsage(url));
	return json({ error: "Not part of the demo." }, 404);
};

/* ------------------------------------------------------------------ AI */

const STANDUP = `**Yesterday**
- Shipped the checkout retry fix (#412) and reviewed the new onboarding flow (#418)
- Triaged three Sentry errors in payments; one is a real regression (PAY-231)

**Today**
- Finish the invoice export (PAY-219) and pair with Mia on the flaky e2e tests
- Prepare the sprint review demo

**Blockers**
- Waiting on design for the empty states (#415)`;

interface ChatRequest {
	format?: Record<string, unknown>;
	messages?: { role: string; content: string }[];
}

/** An Ollama /api/chat answer: prose, or JSON matching the requested schema. */
function chatAnswer(body: ChatRequest) {
	const content = body.format ? JSON.stringify(sampleOf(body.format)) : STANDUP;
	return {
		model: "llama3.2",
		message: { role: "assistant", content },
		done: true,
		prompt_eval_count: 812,
		eval_count: 164,
	};
}

/** Pure: a value that satisfies a JSON Schema, with placeholder content. */
export function sampleOf(schema: Record<string, unknown>): unknown {
	const options = (schema.anyOf ?? schema.oneOf) as
		| Record<string, unknown>[]
		| undefined;
	if (options?.[0]) return sampleOf(options[0]);
	if (Array.isArray(schema.enum)) return schema.enum[0];
	if ("const" in schema) return schema.const;
	switch (schema.type) {
		case "object": {
			const properties = (schema.properties ?? {}) as Record<
				string,
				Record<string, unknown>
			>;
			return Object.fromEntries(
				Object.entries(properties).map(([key, value]) => [
					key,
					sampleOf(value),
				]),
			);
		}
		case "array":
			return [];
		case "number":
		case "integer":
			return (schema.minimum as number | undefined) ?? 0;
		case "boolean":
			return false;
		default:
			return "A demo answer: in the real app, your AI provider writes this.";
	}
}

/* ------------------------------------------------------------ AI usage */

const OLLAMA_MODELS = ["gpt-oss:120b", "qwen3-coder:480b", "glm-5.3-flash"];

function ollamaUsage(now: Date) {
	const buckets = Array.from({ length: 31 }, (_, i) => {
		const from = utcDayStart(now, i - 30);
		const day = from.toISOString().slice(0, 10);
		const weekend = [0, 6].includes(from.getUTCDay());
		const groups = OLLAMA_MODELS.map((model, m) => {
			const requests = weekend
				? 0
				: randomInt(`${day}${model}`, 0, [40, 18, 60][m] ?? 10);
			return {
				model,
				request_count: requests,
				usage_usd: requests * pick([0.012, 0.02, 0.002], m),
				input_tokens: requests * 3200,
				cached_input_tokens: requests * 1200,
				output_tokens: requests * 420,
			};
		}).filter((g) => g.request_count > 0);
		const sum = (
			key: "request_count" | "usage_usd" | "input_tokens" | "output_tokens",
		) => groups.reduce((total, g) => total + g[key], 0);
		return {
			from: from.toISOString(),
			until: utcDayStart(now, i - 29).toISOString(),
			...(i === 30 ? { partial: true } : {}),
			request_count: sum("request_count"),
			usage_usd: sum("usage_usd"),
			input_tokens: sum("input_tokens"),
			cached_input_tokens: 0,
			output_tokens: sum("output_tokens"),
			groups,
		};
	});
	return {
		range: "30d",
		scope: "self",
		granularity: "day",
		group_by: "model",
		buckets,
	};
}

function ollamaBalance(now: Date) {
	return {
		included: {
			balance_usd: 13.4,
			allowance_usd: 20,
			period: {
				from: utcDayStart(now, -12).toISOString(),
				until: utcDayStart(now, 18).toISOString(),
			},
		},
		purchased: { balance_usd: 5 },
	};
}

const CLAUDE_MODELS = [
	"claude-opus-5-5",
	"claude-sonnet-5-5",
	"claude-haiku-5-5",
];

function claudeRows(now: Date, endpoint: "usage" | "cost") {
	const data = [];
	for (let i = 0; i < 30; i++) {
		const start = utcDayStart(now, i - 29);
		const day = start.toISOString().slice(0, 10);
		// Data arrives a few hours late: nothing for today yet.
		if (i === 29) break;
		for (const [m, model] of CLAUDE_MODELS.entries()) {
			const requests = Math.round(
				random(`${day}${model}`) * pick([180, 420, 900], m),
			);
			if (requests === 0) continue;
			const input = requests * pick([6000, 4000, 1500], m);
			const output = requests * pick([900, 600, 200], m);
			const row = {
				starting_at: start.toISOString(),
				ending_at: utcDayStart(now, i - 28).toISOString(),
				group: { model },
			};
			data.push(
				endpoint === "usage"
					? {
							...row,
							usage: {
								uncached_input_tokens: Math.round(input * 0.4),
								cache_creation: {
									ephemeral_1h_input_tokens: 0,
									ephemeral_5m_input_tokens: Math.round(input * 0.1),
								},
								cache_read_input_tokens: Math.round(input * 0.5),
								output_tokens: output,
								total_tokens: input + output,
								server_tool_use: { web_search_requests: 0 },
								requests,
							},
						}
					: {
							...row,
							cost: {
								currency: "USD",
								// Cents, as a decimal string.
								amount: (
									((input / 1e6) * pick([500, 300, 100], m) +
										(output / 1e6) * pick([2500, 1500, 500], m)) *
									0.6
								).toFixed(6),
								list_amount: "0",
								requests,
							},
						},
			);
		}
	}
	return {
		data,
		has_more: false,
		next_page: null,
		data_refreshed_at: new Date(now.getTime() - 3 * 3_600_000).toISOString(),
	};
}

function copilotUsage(url: URL) {
	const day = url.searchParams.get("day");
	const scale = day ? 1 / 12 : 1;
	const item = (model: string, gross: number, multiplier: number) => {
		const quantity = Math.round(gross * scale * multiplier * 10) / 10;
		const billed = day
			? 0
			: Math.max(0, Math.round((quantity - 240) * 10) / 10);
		return {
			product: "copilot",
			sku: "copilot_premium_request",
			model,
			unitType: "requests",
			pricePerUnit: 0.04,
			grossQuantity: quantity,
			grossAmount: quantity * 0.04,
			discountQuantity: quantity - billed,
			discountAmount: (quantity - billed) * 0.04,
			netQuantity: billed,
			netAmount: billed * 0.04,
		};
	};
	return {
		timePeriod: {
			year: Number(url.searchParams.get("year")),
			month: Number(url.searchParams.get("month")),
		},
		user: "demo-user",
		usageItems: [
			item("Claude Opus 5.5", 280, 1),
			item("GPT-5", 96, 1),
			item("Gemini 3 Pro", 30, 1),
		],
	};
}
