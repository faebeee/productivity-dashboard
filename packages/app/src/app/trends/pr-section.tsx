import { useQuery } from "@tanstack/react-query";
import {
	GitPullRequest,
	Info,
	Ruler,
	Timer,
	UserCheck,
	Users,
} from "lucide-react";
import { useMemo } from "react";
import { Bars } from "#/components/charts/bars";
import { RankedBars } from "#/components/charts/ranked-bars";
import { Scatter } from "#/components/charts/scatter";
import { PR_FLOW_LIMIT } from "#/integrations/github/pr-flow";
import type { Week } from "#/lib/weeks";
import {
	authorsYouReviewed,
	cycleBySize,
	flowSummary,
	formatHours,
	reviewersOfMine,
	sizePoints,
	weeklyCycle,
} from "./pr-stats";
import { trendsQueries } from "./queries";
import { Panel, resultValue, SourceNote, StatTiles } from "./section-kit";

const compact = new Intl.NumberFormat(undefined, { notation: "compact" });

/**
 * Pull requests: how long yours take from opened to merged, who reviews
 * them, whose you review and how fast, and size against time to merge.
 */
export function PrSection({
	weeks,
	now,
}: {
	weeks: readonly Week[];
	now: Date;
}) {
	const from = weeks[0]?.from ?? now;
	const to = weeks.at(-1)?.to ?? now;
	const query = useQuery(trendsQueries.prFlow(from, to));
	const flow = resultValue(query);
	const data = useMemo(() => {
		if (!flow) return undefined;
		return {
			summary: flowSummary(flow.mine, flow.given),
			weekly: weeklyCycle(flow.mine, weeks),
			reviewers: reviewersOfMine(flow.mine),
			authors: authorsYouReviewed(flow.given),
			sizes: cycleBySize(flow.mine),
			points: sizePoints(flow.mine),
		};
	}, [flow, weeks]);
	const s = data?.summary;
	const loading = query.isPending;

	return (
		<div className="space-y-4">
			<SourceNote query={query} name="GitHub" what="your pull requests" />
			{(loading || data) && (
				<StatTiles
					loading={loading}
					tiles={[
						{
							label: "Opened → merged",
							value: formatHours(s?.cycle),
							note: `median, ${s?.merged ?? 0} merged`,
						},
						{
							label: "To first review",
							value: formatHours(s?.toFirstReview),
							note: "median, by someone else",
						},
						{
							label: "Review → merged",
							value: formatHours(s?.reviewToMerge),
							note: "median",
						},
						{
							label: "Merged unreviewed",
							value: String(s?.unreviewed ?? 0),
							note: "no review by anyone else",
						},
						{
							label: "Reviews you gave",
							value: String(s?.reviewsGiven ?? 0),
							note: "PRs of others",
						},
						{
							label: "Your turnaround",
							value: formatHours(s?.yourTurnaround),
							note: "median, PR opened → your review",
						},
					]}
				/>
			)}
			{flow?.capped && (
				<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
					<Info className="size-3.5" />
					Only the newest {PR_FLOW_LIMIT} merged and {PR_FLOW_LIMIT} reviewed
					PRs are looked at: each takes its own requests. A shorter period
					covers them all.
				</p>
			)}
			{data && (
				<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
					<div className="grid gap-4">
						<Panel
							title="Opened → merged per week"
							icon={Timer}
							hint="median of the PRs merged that week"
						>
							<Bars
								label="Median hours from opened to merged, per week"
								height={96}
								bars={weeks.map((w, i) => ({
									key: w.key,
									label: w.label,
									value: data.weekly[i] ?? 0,
									partial: w.to > now,
								}))}
								format={(v) => (v === 0 ? "no PRs merged" : formatHours(v))}
							/>
						</Panel>
						<Panel
							title="Size against time to merge"
							icon={Ruler}
							hint="each dot a merged PR"
						>
							{data.points.length > 1 ? (
								<Scatter
									label="Lines changed against hours from opened to merged, one dot per PR"
									points={data.points.map((p) => ({
										key: p.key,
										x: p.lines,
										y: p.hours,
										label: p.title,
										href: p.url,
									}))}
									x={{
										label: "lines changed",
										ticks: [1, 10, 100, 1000, 10_000],
										format: (v) =>
											`${compact.format(Math.round(v))} line${Math.round(v) === 1 ? "" : "s"}`,
									}}
									y={{
										label: "time to merge",
										ticks: [1, 4, 24, 72, 168, 720],
										format: formatHours,
									}}
								/>
							) : (
								<p className="text-sm text-muted-foreground">
									Too few merged PRs to compare.
								</p>
							)}
							<table className="mt-3 w-full text-xs tabular-nums">
								<caption className="sr-only">
									Median time to merge by PR size
								</caption>
								<thead>
									<tr className="text-muted-foreground">
										<th scope="col" className="py-1 text-left font-medium">
											Size
										</th>
										<th scope="col" className="py-1 text-right font-medium">
											PRs
										</th>
										<th scope="col" className="py-1 text-right font-medium">
											Median to merge
										</th>
									</tr>
								</thead>
								<tbody>
									{data.sizes.map((b) => (
										<tr key={b.label} className="border-t">
											<th scope="row" className="py-1 text-left font-normal">
												{b.label}
											</th>
											<td className="py-1 text-right">{b.count}</td>
											<td className="py-1 text-right">
												{formatHours(b.medianCycle)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</Panel>
					</div>
					<div className="grid gap-4">
						<Panel
							title="Who reviews your PRs"
							icon={UserCheck}
							hint="PRs reviewed"
						>
							<RankedBars
								label="Reviewers of your pull requests"
								bars={data.reviewers.map((r) => ({
									key: r.name,
									label: r.name,
									value: r.count,
								}))}
								format={(n) => `${n} PR${n === 1 ? "" : "s"}`}
								empty="Nobody else reviewed your merged PRs in this period."
							/>
						</Panel>
						<Panel
							title="Whose PRs you review"
							icon={Users}
							hint="PRs reviewed"
						>
							<RankedBars
								label="Authors whose pull requests you reviewed"
								bars={data.authors.map((r) => ({
									key: r.name,
									label: r.name,
									value: r.count,
								}))}
								format={(n) => `${n} PR${n === 1 ? "" : "s"}`}
								empty="You didn't review anyone's PRs in this period."
							/>
						</Panel>
					</div>
				</div>
			)}
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<GitPullRequest className="size-3.5" />
				Your PRs merged in the period, and the PRs of others you reviewed, read
				from GitHub with their reviews.
			</p>
		</div>
	);
}
