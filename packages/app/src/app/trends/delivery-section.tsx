import { useQuery } from "@tanstack/react-query";
import { Bug, CircleX, Hammer, Info, Rocket, ShieldAlert } from "lucide-react";
import { useMemo } from "react";
import { Bars } from "#/components/charts/bars";
import { formatDuration } from "#/lib/time";
import type { Week } from "#/lib/weeks";
import { deliverySummary, deliveryWeeks } from "./delivery";
import { trendsQueries } from "./queries";
import {
	Panel,
	percent,
	resultValue,
	SourceNote,
	StatTiles,
} from "./section-kit";

/**
 * Delivery, DORA-style: production deploys (Vercel), how many failed, build
 * time, new errors (Sentry), and outages with time to recover (UptimeRobot).
 */
export function DeliverySection({
	weeks,
	now,
}: {
	weeks: readonly Week[];
	now: Date;
}) {
	const from = weeks[0]?.from ?? now;
	const deployments = useQuery(trendsQueries.deployments(from));
	const errors = useQuery(trendsQueries.newErrors(from));
	const incidents = useQuery(trendsQueries.incidents(from));

	const deploys = resultValue(deployments);
	const issues = resultValue(errors);
	const outages = resultValue(incidents);
	const data = useMemo(() => {
		const input = {
			deployments: deploys?.deployments ?? [],
			newErrors: (issues?.issues ?? []).map((i) => i.firstSeen),
			incidents: outages?.incidents ?? [],
			now,
		};
		const rows = deliveryWeeks(weeks, input);
		return { rows, summary: deliverySummary(rows, input, from) };
	}, [deploys, issues, outages, weeks, now, from]);
	const s = data.summary;
	const loading =
		deployments.isPending || errors.isPending || incidents.isPending;
	const capped = deploys?.capped || issues?.capped || outages?.capped;
	const bars = (value: (r: (typeof data.rows)[number]) => number) =>
		data.rows.map((r) => ({
			key: r.week.key,
			label: r.week.label,
			value: value(r),
			partial: r.partial,
		}));
	const plural = (n: number, word: string) =>
		`${n} ${word}${n === 1 ? "" : "s"}`;

	return (
		<div className="space-y-4">
			<div className="space-y-1">
				<SourceNote query={deployments} name="Vercel" what="deploys" />
				<SourceNote query={errors} name="Sentry" what="new errors" />
				<SourceNote query={incidents} name="UptimeRobot" what="outages" />
			</div>
			<StatTiles
				loading={loading}
				tiles={[
					{
						label: "Production deploys",
						value: deploys ? String(s.perWeek) : "–",
						note: deploys ? `per week, ${s.deploys} in all` : "Vercel",
					},
					{
						label: "Failed deploys",
						value: deploys ? percent(s.failureRate) : "–",
						note: deploys ? "of production builds" : "Vercel",
					},
					{
						label: "Build time",
						value:
							s.buildMinutes === undefined
								? "–"
								: formatDuration(s.buildMinutes),
						note: "median, successful builds",
					},
					{
						label: "New errors",
						value: issues ? String(s.newErrors) : "–",
						note: issues ? "first seen in the period" : "Sentry",
					},
					{
						label: "Outages",
						value: outages ? String(s.incidents) : "–",
						note: outages
							? `${formatDuration(s.downtimeMinutes)} down in all`
							: "UptimeRobot",
					},
					{
						label: "Time to recover",
						value:
							s.recoveryMinutes === undefined
								? "–"
								: formatDuration(s.recoveryMinutes),
						note: "median, down → up",
					},
				]}
			/>
			{capped && (
				<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
					<Info className="size-3.5" />A source returned as many results as it
					gives at once, so the earliest weeks may be low. A shorter period
					gives exact numbers.
				</p>
			)}
			<div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
				{deploys && (
					<Panel title="Production deploys" icon={Rocket} hint="per week">
						<Bars
							label="Production deploys per week"
							bars={bars((r) => r.deploys)}
							format={(v) => plural(v, "deploy")}
						/>
					</Panel>
				)}
				{deploys && (
					<Panel
						title="Failed deploys"
						icon={CircleX}
						hint="production builds that failed"
					>
						<Bars
							label="Failed production deploys per week"
							bars={bars((r) => r.failed)}
							format={(v) =>
								v === 0 ? "none failed" : `${plural(v, "deploy")} failed`
							}
						/>
						{s.deploys > 0 && (
							<p className="mt-2 flex items-center gap-1.5 text-xs">
								{s.failureRate ? (
									<CircleX className="size-3.5 text-destructive" />
								) : (
									<Hammer className="size-3.5 text-muted-foreground" />
								)}
								{percent(s.failureRate)} of {plural(s.deploys, "deploy")} failed
							</p>
						)}
					</Panel>
				)}
				{issues && (
					<Panel title="New errors" icon={Bug} hint="Sentry issues first seen">
						<Bars
							label="New Sentry issues per week"
							bars={bars((r) => r.newErrors)}
							format={(v) => plural(v, "new issue")}
						/>
					</Panel>
				)}
				{outages && (
					<Panel
						title="Downtime"
						icon={ShieldAlert}
						hint="monitors down, per week"
					>
						<Bars
							label="Downtime per week"
							bars={bars((r) => r.downtimeMinutes)}
							format={(v) =>
								v === 0 ? "no downtime" : `${formatDuration(v)} down`
							}
						/>
					</Panel>
				)}
			</div>
			<p className="text-xs text-muted-foreground">
				Deploys are production deploys of the Vercel projects you follow
				(finished ones: still building or canceled don't count). Build time
				stands in for lead time: Vercel doesn't say when the code was written.
			</p>
		</div>
	);
}
