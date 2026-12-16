import { describe, expect, it } from "vitest";
import type { UptimeIncident } from "#/integrations/uptimerobot/mapper";
import type { VercelDeployment } from "#/integrations/vercel/mapper";
import { lastWeeks } from "#/lib/weeks";
import { deliverySummary, deliveryWeeks } from "./delivery";

const now = new Date(2026, 11, 16, 12);
const weeks = lastWeeks(now, 2);
const lastWeek = (day: number, hour = 10) =>
	new Date(2026, 11, day, hour).toISOString();

const deploy = (
	createdAt: string,
	state: VercelDeployment["state"],
	durationMs?: number,
) =>
	({
		id: createdAt + state,
		createdAt,
		state,
		isProduction: true,
		durationMs,
	}) as VercelDeployment;

const incident = (start: string, end: string | null): UptimeIncident => ({
	id: start,
	monitorId: 1,
	monitorName: "web",
	type: "Downtime",
	reason: null,
	startedAt: start,
	resolvedAt: end,
	url: "",
});

describe("delivery", () => {
	const input = {
		deployments: [
			deploy(lastWeek(8), "ready", 120_000),
			deploy(lastWeek(9), "error"),
			deploy(lastWeek(10), "ready", 60_000),
			deploy(lastWeek(15), "ready", 90_000),
			deploy(lastWeek(15, 11), "building"),
		],
		newErrors: [lastWeek(9), lastWeek(15)],
		incidents: [
			incident(lastWeek(9, 10), new Date(2026, 11, 9, 10, 30).toISOString()),
			incident(new Date(2026, 11, 16, 11, 50).toISOString(), null),
		],
		now,
	};

	it("counts per week, ongoing downtime up to now", () => {
		const rows = deliveryWeeks(weeks, input);
		expect(
			rows.map((r) => [
				r.deploys,
				r.failed,
				r.newErrors,
				r.incidents,
				r.downtimeMinutes,
				r.partial,
			]),
		).toEqual([
			[3, 1, 1, 1, 30, false],
			[1, 0, 1, 1, 10, true],
		]);
	});

	it("sums up rates and medians", () => {
		const rows = deliveryWeeks(weeks, input);
		expect(deliverySummary(rows, input, weeks[0]?.from ?? now)).toEqual({
			deploys: 4,
			perWeek: 3,
			failureRate: 0.25,
			buildMinutes: 1.5,
			newErrors: 2,
			incidents: 2,
			recoveryMinutes: 30,
			downtimeMinutes: 40,
		});
	});
});
