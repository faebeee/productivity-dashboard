/**
 * UptimeRobot's API v3, answered from sample data. The demo token vault
 * sends api.uptimerobot.com requests here, so the real client, service and
 * mapping run on it: one monitor is down, one is being confirmed.
 */

const MIN = 60_000;
const HOUR = 60 * MIN;

const at = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();

/** 24 hourly buckets, as fractions; `dips` lowers the most recent ones. */
function lastDay(dips: number[] = []) {
	const now = Date.now();
	return {
		bucketSize: 3600,
		histogram: Array.from({ length: 24 }, (_, i) => ({
			timestamp: Math.floor((now - (23 - i) * HOUR) / 1000),
			uptime: dips[i - (24 - dips.length)] ?? 1,
		})),
	};
}

const monitors = () => [
	{
		id: 801,
		friendlyName: "Checkout API",
		url: "https://api.acme.example/health",
		type: "KEYWORD",
		status: "DOWN",
		tags: [{ name: "production" }],
		lastIncident: {
			id: "inc-ongoing",
			status: "Started",
			reason: "HTTP 503 - Service Unavailable",
			startedAt: at(18 * MIN),
		},
		lastDayUptimes: lastDay([0.97, 0.7]),
	},
	{
		id: 802,
		friendlyName: "Payments webhook",
		url: "https://hooks.acme.example/payments",
		type: "HTTP",
		status: "LOOKS_DOWN",
		lastIncident: {
			id: "inc-confirming",
			reason: "Connection Timeout",
			startedAt: at(1 * MIN),
		},
		lastDayUptimes: lastDay([0.99]),
	},
	{
		id: 803,
		friendlyName: "acme.example",
		url: "https://acme.example",
		type: "HTTP",
		status: "UP",
		lastDayUptimes: lastDay(),
	},
	{
		id: 804,
		friendlyName: "Docs",
		url: "https://docs.acme.example",
		type: "HTTP",
		status: "UP",
		lastDayUptimes: lastDay([1, 0.985, 1, 1]),
	},
	{
		id: 805,
		friendlyName: "Nightly export (heartbeat)",
		url: null,
		type: "HEARTBEAT",
		status: "UP",
		lastDayUptimes: lastDay(),
	},
	{
		id: 806,
		friendlyName: "Staging",
		url: "https://staging.acme.example",
		type: "HTTP",
		status: "PAUSED",
		lastDayUptimes: null,
	},
];

const incidents = () => [
	{
		id: "inc-ongoing",
		type: "Downtime",
		reason: "HTTP 503 - Service Unavailable",
		monitor: { id: 801, friendlyName: "Checkout API" },
		startedAt: at(18 * MIN),
		resolvedAt: null,
	},
	{
		id: "inc-3",
		type: "Downtime",
		reason: "Connection Timeout",
		monitor: { id: 804, friendlyName: "Docs" },
		startedAt: at(3 * HOUR + 12 * MIN),
		resolvedAt: at(2 * HOUR + 50 * MIN),
	},
	{
		id: "inc-2",
		type: "SlowResponse",
		reason: "Response time above 2,000 ms",
		monitor: { id: 801, friendlyName: "Checkout API" },
		startedAt: at(28 * HOUR),
		resolvedAt: at(27 * HOUR + 35 * MIN),
	},
	{
		id: "inc-1",
		type: "Downtime",
		reason: "HTTP 502 - Bad Gateway",
		monitor: { id: 803, friendlyName: "acme.example" },
		startedAt: at(4 * 24 * HOUR),
		resolvedAt: at(4 * 24 * HOUR - 6 * MIN),
	},
];

/** The response for an API v3 request, or undefined for anything else. */
export function uptimeRobotResponse(url: URL): unknown {
	switch (url.pathname) {
		case "/v3/monitors":
			return { data: monitors(), nextLink: null };
		case "/v3/incidents": {
			const after = Date.parse(url.searchParams.get("started_after") ?? "");
			return {
				data: incidents().filter(
					(i) => Number.isNaN(after) || Date.parse(i.startedAt) >= after,
				),
				nextLink: null,
			};
		}
		case "/v3/user/me":
			return {
				email: "demo@acme.example",
				fullName: "Demo User",
				monitorsCount: 6,
				monitorLimit: 50,
				activeSubscription: { plan: "Solo", monitorLimit: 50 },
			};
		default:
			return undefined;
	}
}
