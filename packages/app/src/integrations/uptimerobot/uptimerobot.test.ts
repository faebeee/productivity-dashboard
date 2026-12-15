import { fakeFetch } from "@dashboard/platform/testing/fake-fetch";
import { describe, expect, it } from "vitest";
import { createUptimeRobotApi } from "./api/client";
import type { ApiIncident, ApiMonitor } from "./api/schemas";
import { describeUptimeRobotAccount } from "./integration";
import {
	formatSpan,
	incidentToWorkItem,
	monitorsToAttention,
	toIncident,
	toIso,
	toMonitor,
	uptimePercent,
} from "./mapper";
import { formatUptime } from "./monitor-list";
import {
	createUptimeRobotService,
	incidentWindowStart,
	nextCursor,
} from "./service";

const NOW = new Date("2026-12-15T12:00:00Z");

const monitor = (id: number, extra: Partial<ApiMonitor> = {}): ApiMonitor => ({
	id,
	friendlyName: `Site ${id}`,
	url: `https://site${id}.example`,
	type: "HTTP",
	status: "UP",
	...extra,
});

const incident = (
	id: string,
	extra: Partial<ApiIncident> = {},
): ApiIncident => ({
	id,
	type: "Downtime",
	reason: "Connection Timeout",
	monitor: { id: 7, friendlyName: "API" },
	startedAt: "2026-12-15T10:00:00Z",
	resolvedAt: "2026-12-15T10:25:00Z",
	...extra,
});

describe("uptimerobot mapper", () => {
	it("maps a down monitor with when and why it went down", () => {
		const m = toMonitor(
			monitor(1, {
				status: "DOWN",
				lastIncident: {
					id: "i1",
					reason: "HTTP 503",
					startedAt: "2026-12-15T11:48:00Z",
				},
			}),
		);
		expect(m).toMatchObject({
			status: "down",
			downSince: "2026-12-15T11:48:00.000Z",
			reason: "HTTP 503",
			target: "https://site1.example",
			url: "https://dashboard.uptimerobot.com/monitors/1",
		});
	});

	it("ignores the last incident of a monitor that is up again", () => {
		const m = toMonitor(
			monitor(2, {
				lastIncident: { id: "old", reason: "Timeout", startedAt: 1 },
			}),
		);
		expect(m.downSince).toBeNull();
		expect(m.reason).toBeNull();
	});

	it("maps every status and treats unknown ones as not checked yet", () => {
		const statuses = ["PAUSED", "STARTED", "UP", "LOOKS_DOWN", "DOWN", "NEW"];
		expect(
			statuses.map((s) => toMonitor(monitor(1, { status: s })).status),
		).toEqual(["paused", "pending", "up", "looks_down", "down", "pending"]);
	});

	it("reads timestamps as ISO, Unix seconds or Unix milliseconds", () => {
		expect(toIso("2026-12-15T10:00:00Z")).toBe("2026-12-15T10:00:00.000Z");
		expect(toIso(1_765_800_000)).toBe(toIso(1_765_800_000_000));
		expect(toIso("not a date")).toBeNull();
		expect(toIso(null)).toBeNull();
	});

	it("averages the 24-hour histogram, whether fractions or percentages", () => {
		expect(uptimePercent([{ uptime: 1 }, { uptime: 0.5 }])).toBe(75);
		expect(uptimePercent([{ uptime: 100 }, { uptime: 50 }])).toBe(75);
		expect(uptimePercent([{ uptime: 0 }, { uptime: 0 }])).toBe(0);
		expect(uptimePercent([])).toBeNull();
		expect(uptimePercent(undefined)).toBeNull();
	});

	it("formats uptime without rounding a short outage up to 100%", () => {
		expect(formatUptime(100)).toBe("100%");
		expect(formatUptime(99.999)).toBe("99.99%");
		expect(formatUptime(87.56)).toBe("87.5%");
	});

	it("formats how long something lasted", () => {
		expect(formatSpan("2026-12-15T11:48:00Z", NOW)).toBe("12 min");
		expect(formatSpan("2026-12-15T09:00:00Z", NOW)).toBe("3 h");
		expect(formatSpan("2026-12-15T08:55:00Z", NOW)).toBe("3 h 5 min");
		expect(formatSpan("2026-12-11T12:00:00Z", NOW)).toBe("4 days");
	});
});

describe("uptimerobot urgent and feed", () => {
	it("makes down monitors urgent right now, and only those", () => {
		const items = monitorsToAttention(
			[
				toMonitor(
					monitor(1, {
						status: "DOWN",
						lastIncident: {
							id: "i1",
							reason: "HTTP 503",
							startedAt: "2026-12-15T11:48:00Z",
						},
					}),
				),
				toMonitor(monitor(2, { status: "LOOKS_DOWN" })),
				toMonitor(monitor(3, { status: "PAUSED" })),
				toMonitor(monitor(4)),
			],
			NOW,
		);
		expect(items).toEqual([
			expect.objectContaining({
				id: "uptimerobot:monitor-1:down",
				reason: "monitor_down",
				urgency: "now",
				title: "Site 1 is down",
				label: "Down for 12 min",
				context: "HTTP 503 · https://site1.example",
				at: "2026-12-15T11:48:00.000Z",
			}),
		]);
	});

	it("turns incidents into feed items", () => {
		const resolved = toIncident(incident("a"));
		const ongoing = toIncident(incident("b", { resolvedAt: null }));
		if (!resolved || !ongoing) throw new Error("unreadable incident");
		expect(incidentToWorkItem(resolved)).toMatchObject({
			id: "uptimerobot:incident-a",
			kind: "incident",
			title: "API was down",
			status: "Resolved after 25 min",
			updatedAt: "2026-12-15T10:25:00.000Z",
			context: "Connection Timeout",
			url: "https://dashboard.uptimerobot.com/monitors/7",
		});
		expect(incidentToWorkItem(ongoing)).toMatchObject({
			title: "API is down",
			status: "Ongoing",
			updatedAt: "2026-12-15T10:00:00.000Z",
		});
	});

	it("drops incidents without a readable start", () => {
		expect(toIncident(incident("x", { startedAt: "soon" }))).toBeNull();
	});
});

describe("uptimerobot service", () => {
	it("reads every page of monitors, worst status first", async () => {
		const fetch = fakeFetch({
			"/v3/monitors": (url: URL) =>
				url.searchParams.get("cursor") === "200"
					? { data: [monitor(3, { status: "DOWN" })], nextLink: null }
					: {
							data: [monitor(1), monitor(2, { status: "PAUSED" })],
							nextLink:
								"https://api.uptimerobot.com/v3/monitors?cursor=200&limit=200",
						},
		});
		const monitors = await createUptimeRobotService(
			createUptimeRobotApi("c", fetch),
		).monitors();
		expect(monitors.map((m) => [m.id, m.status])).toEqual([
			[3, "down"],
			[1, "up"],
			[2, "paused"],
		]);
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(String(fetch.mock.calls[0]?.[0])).toContain("limit=200");
	});

	it("asks for a week of incidents from midnight UTC, so the request stays cacheable", async () => {
		const fetch = fakeFetch({
			"/v3/incidents": {
				data: [
					incident("old", {
						startedAt: "2026-12-10T08:00:00Z",
						resolvedAt: "2026-12-10T08:05:00Z",
					}),
					incident("new"),
				],
				nextLink: null,
			},
		});
		const service = createUptimeRobotService(createUptimeRobotApi("c", fetch));
		const incidents = await service.incidents(NOW);
		expect(incidents.map((i) => i.id)).toEqual(["new", "old"]);
		const url = new URL(String(fetch.mock.calls[0]?.[0]));
		expect(url.searchParams.get("started_after")).toBe(
			"2026-12-08T00:00:00.000Z",
		);
		// Live and the digest only get the last three days.
		expect((await service.recentIncidents(NOW)).map((i) => i.id)).toEqual([
			"new",
		]);
	});

	it("starts the incident window at 00:00 UTC a week back", () => {
		expect(
			incidentWindowStart(new Date("2026-12-15T23:59:00Z")).toISOString(),
		).toBe("2026-12-08T00:00:00.000Z");
	});

	it("takes the cursor from nextLink", () => {
		expect(
			nextCursor("https://api.uptimerobot.com/v3/monitors?cursor=42&limit=200"),
		).toBe("42");
		expect(nextCursor("/v3/incidents?cursor=abc")).toBe("abc");
		expect(nextCursor(null)).toBeUndefined();
		expect(
			nextCursor("https://api.uptimerobot.com/v3/monitors"),
		).toBeUndefined();
	});

	it("labels the account with its name and plan", async () => {
		const fetch = fakeFetch({
			"/v3/user/me": {
				email: "ada@example.com",
				fullName: "Ada Lovelace",
				monitorsCount: 3,
				monitorLimit: 50,
				activeSubscription: { plan: "Free", monitorLimit: 50 },
			},
		});
		expect(
			await describeUptimeRobotAccount(createUptimeRobotApi("c", fetch)),
		).toEqual({
			label: "Ada Lovelace (Free)",
			meta: { email: "ada@example.com" },
		});
	});
});
