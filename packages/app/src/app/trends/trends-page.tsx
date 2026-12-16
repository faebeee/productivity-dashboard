import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import { Skeleton } from "@dashboard/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Bars } from "#/components/charts/bars";
import { Segmented } from "#/components/segmented/segmented";
import { SourceErrors } from "#/components/widget-kit/source-errors";
import { activityQueries } from "#/features/activity/queries";
import { todayQueries } from "#/features/today/queries";
import { formatDuration } from "#/lib/time";
import { lastWeeks } from "#/lib/weeks";
import { buildTrends, summarizeMetric, type WeekTrend } from "./build-trends";
import { CalendarSection } from "./calendar-section";
import { DeliverySection } from "./delivery-section";
import {
	ACTIVITY_PAGE_LIMIT,
	activityCapped,
	type PeriodStats,
} from "./period-stats";
import { PrSection } from "./pr-section";
import { RhythmSection } from "./rhythm-section";

interface Metric {
	key: string;
	label: string;
	hint?: string;
	value: (stats: PeriodStats) => number;
	format?: (value: number) => string;
}

const hours = (minutes: number) => formatDuration(minutes);

const METRICS: Metric[] = [
	{ key: "merged", label: "PRs merged", value: (s) => s.merged },
	{ key: "reviewed", label: "Reviews", value: (s) => s.reviewed },
	{ key: "resolved", label: "Issues resolved", value: (s) => s.resolved },
	{ key: "commits", label: "Commits", value: (s) => s.commits },
	{
		key: "meetings",
		label: "Meeting time",
		value: (s) => s.meetingMinutes,
		format: hours,
	},
	{
		key: "focus",
		label: "Focus time",
		hint: "Workday blocks of 1h+ without meetings",
		value: (s) => s.focusMinutes,
		format: hours,
	},
	{ key: "today", label: "Today items done", value: (s) => s.todayDone },
	// No "emails sent": mail sources report one short page, not a count.
];

const SPANS = [4, 8, 12] as const;
type Span = (typeof SPANS)[number];

/**
 * Personal trends: your numbers per week over the last weeks, each as a
 * small column chart, compared with your own average. Composes Activity,
 * the calendars and Today (hence `app/`).
 */
const SECTIONS = [
	{ value: "overview", label: "Overview" },
	{ value: "calendar", label: "Calendar" },
	{ value: "prs", label: "Pull requests" },
	{ value: "delivery", label: "Delivery" },
	{ value: "rhythm", label: "Rhythm" },
] as const;
type Section = (typeof SECTIONS)[number]["value"];

export function TrendsPage() {
	const [section, setSection] = useState<Section>("overview");
	const [span, setSpan] = useState<Span>(8);
	const [view, setView] = useState<"charts" | "table">("charts");
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	// Fixed while the page is open, so the query keys stay stable.
	const now = useMemo(() => new Date(), []);
	const weeks = useMemo(() => lastWeeks(now, span), [now, span]);
	const from = weeks[0]?.from ?? now;
	const to = weeks.at(-1)?.to ?? now;

	const activity = useQuery(activityQueries.between(from, to));
	const agenda = useQuery(todayQueries.agendaBetween(from, to));
	const completed = useQuery(todayQueries.completedSince(from));

	const workday = useMemo(
		() => ({
			start: minutesOfDay(prefs.workdayStart),
			end: minutesOfDay(prefs.workdayEnd),
		}),
		[prefs.workdayStart, prefs.workdayEnd],
	);

	const trends = useMemo(
		() =>
			activity.data && agenda.data && completed.data
				? buildTrends(weeks, {
						now,
						activity: activity.data.items,
						events: agenda.data.items,
						completed: completed.data,
						workday,
					})
				: undefined,
		[weeks, now, activity.data, agenda.data, completed.data, workday],
	);
	const errors = [
		...(activity.data?.errors ?? []),
		...(agenda.data?.errors ?? []),
	];
	const capped = activity.data ? activityCapped(activity.data.items) : false;
	const failed = activity.error ?? agenda.error ?? completed.error;

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<Segmented
					label="Section"
					options={[...SECTIONS]}
					value={section}
					onChange={setSection}
				/>
				<Segmented
					label="Period"
					options={SPANS.map((s) => ({ value: s, label: `${s} weeks` }))}
					value={span}
					onChange={setSpan}
				/>
				{section === "overview" && (
					<Segmented
						label="View"
						options={[
							{ value: "charts" as const, label: "Charts" },
							{ value: "table" as const, label: "Table" },
						]}
						value={view}
						onChange={setView}
					/>
				)}
				<span className="text-xs text-muted-foreground">
					{section === "overview" &&
						"Compared with your average of the weeks before. "}
					The current week is drawn dashed: it isn't over yet.
				</span>
			</div>

			{section === "calendar" && (
				<CalendarSection
					events={agenda.data?.items}
					weeks={weeks}
					now={now}
					workday={workday}
				/>
			)}
			{section === "prs" && <PrSection weeks={weeks} now={now} />}
			{section === "delivery" && <DeliverySection weeks={weeks} now={now} />}
			{section === "rhythm" && (
				<RhythmSection
					weeks={weeks}
					now={now}
					activity={activity.data?.items}
					trends={trends}
					workday={workday}
				/>
			)}
			{section === "overview" && (
				<>
					<SourceErrors errors={errors} />
					{failed && (
						<p className="text-sm text-destructive">{failed.message}</p>
					)}
					{capped && (
						<p className="flex items-center gap-2 text-xs text-muted-foreground">
							<Info className="size-3.5" />
							Some counts reached a source's limit of {ACTIVITY_PAGE_LIMIT}{" "}
							results for the period, so they may be low. A shorter period gives
							exact numbers.
						</p>
					)}

					{view === "table" && trends ? (
						<TrendsTable trends={trends} />
					) : (
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
							{METRICS.map((metric) => (
								<MetricCard key={metric.key} metric={metric} trends={trends} />
							))}
						</div>
					)}
					<p className="text-xs text-muted-foreground">
						Meeting and focus time come from your calendars, the rest from your
						connected tools and your Today list. Nothing leaves this computer.
					</p>
				</>
			)}
		</div>
	);
}

function MetricCard({
	metric,
	trends,
}: {
	metric: Metric;
	trends: WeekTrend[] | undefined;
}) {
	const format = metric.format ?? String;
	const summary = trends ? summarizeMetric(trends, metric.value) : undefined;
	const current = trends?.at(-1);
	return (
		<section
			aria-label={metric.label}
			className="min-w-0 rounded-xl border bg-card p-4 shadow-xs"
		>
			<p
				className="text-xs font-medium text-muted-foreground"
				title={metric.hint}
			>
				{metric.label}
			</p>
			{trends && summary && current ? (
				<>
					<div className="mt-1 flex items-baseline gap-2">
						<span className="font-display text-2xl font-semibold tracking-tight tabular-nums">
							{summary.last === undefined ? "–" : format(summary.last)}
						</span>
						<span className="text-xs text-muted-foreground">last week</span>
					</div>
					<p className="mb-3 truncate text-xs text-muted-foreground tabular-nums">
						{changeText(summary.change, summary.average, format)} ·{" "}
						{format(metric.value(current.stats))} so far this week
					</p>
					<Bars
						label={`${metric.label} per week`}
						format={format}
						bars={trends.map((t) => ({
							key: t.week.key,
							label: t.week.label,
							value: metric.value(t.stats),
							partial: t.partial,
						}))}
					/>
				</>
			) : (
				<div className="mt-2 space-y-2">
					<Skeleton className="h-8 w-16" />
					<Skeleton className="h-[72px] w-full" />
				</div>
			)}
		</section>
	);
}

/** "↑ 25% vs. avg 4", "same as avg", "avg 4". Neutral: more isn't always better. */
function changeText(
	change: number | undefined,
	average: number | undefined,
	format: (v: number) => string,
): string {
	if (average === undefined) return "No earlier weeks";
	const avg = `avg ${format(Math.round(average))}`;
	if (change === undefined) return avg;
	const pct = Math.round(change * 100);
	if (pct === 0) return `same as ${avg}`;
	return `${pct > 0 ? "↑" : "↓"} ${Math.abs(pct)}% vs. ${avg}`;
}

function TrendsTable({ trends }: { trends: WeekTrend[] }) {
	return (
		<div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
			<table className="w-full text-sm tabular-nums">
				<thead>
					<tr className="border-b text-xs text-muted-foreground">
						<th scope="col" className="px-3 py-2 text-left font-medium">
							Week of
						</th>
						{METRICS.map((m) => (
							<th
								key={m.key}
								scope="col"
								className="px-3 py-2 text-right font-medium"
							>
								{m.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{[...trends].reverse().map((t) => (
						<tr key={t.week.key} className="border-b last:border-0">
							<th scope="row" className="px-3 py-2 text-left font-normal">
								{t.week.label}
								{t.partial && (
									<span className="ml-1 text-xs text-muted-foreground">
										(so far)
									</span>
								)}
							</th>
							{METRICS.map((m) => (
								<td key={m.key} className="px-3 py-2 text-right">
									{(m.format ?? String)(m.value(t.stats))}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
