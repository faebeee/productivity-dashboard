import type { ActivityItem } from "@dashboard/core/insights";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Clock, GitBranch, GitCommitHorizontal, Info } from "lucide-react";
import { useMemo } from "react";
import { Bars } from "#/components/charts/bars";
import { HourHeatmap } from "#/components/charts/heatmap";
import { localFoldersHost } from "#/features/local-folders/fetchers";
import { localHistoryQueries } from "#/features/local-folders/history";
import { useContextFolders } from "#/features/local-folders/use-context-folders";
import { formatDuration, formatRelative } from "#/lib/time";
import type { Week } from "#/lib/weeks";
import type { WeekTrend } from "./build-trends";
import { trendsQueries } from "./queries";
import {
	commitHeatmap,
	commitTimes,
	outsideWorkday,
	trackedWeeks,
} from "./rhythm";
import {
	Panel,
	percent,
	resultValue,
	SourceNote,
	StatTiles,
} from "./section-kit";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Working rhythm: when you commit (pushed and local), how much you tracked
 * next to meeting and focus time, and work that is only on this computer.
 */
export function RhythmSection({
	weeks,
	now,
	activity,
	trends,
	workday,
}: {
	weeks: readonly Week[];
	now: Date;
	activity: readonly ActivityItem[] | undefined;
	trends: readonly WeekTrend[] | undefined;
	workday: { start: number; end: number };
}) {
	const from = weeks[0]?.from ?? now;
	const to = weeks.at(-1)?.to ?? now;
	const hasLocal = Boolean(localFoldersHost());
	const { folders } = useContextFolders();
	const repos = useMemo(() => folders.flatMap((f) => f.repos), [folders]);
	const days = Math.min(
		400,
		Math.ceil((now.getTime() - from.getTime()) / DAY_MS) + 1,
	);
	const local = useQuery({
		...localHistoryQueries.myCommits(repos, days),
		enabled: hasLocal && repos.length > 0,
	});
	const localOnly = useQuery({
		...localHistoryQueries.localOnly(repos),
		enabled: hasLocal && repos.length > 0,
	});
	const worked = useQuery(trendsQueries.worked(from, to));
	const workedDays = resultValue(worked);

	const commits = useMemo(() => {
		if (!activity) return undefined;
		const times = commitTimes(
			activity,
			(local.data ?? []).flatMap((r) => r.commits),
			from,
			to,
		);
		return {
			count: times.length,
			grid: commitHeatmap(times),
			outside: outsideWorkday(times, workday),
		};
	}, [activity, local.data, from, to, workday]);
	const tracked = useMemo(
		() => (workedDays ? trackedWeeks(workedDays, weeks, now) : undefined),
		[workedDays, weeks, now],
	);
	const fullTracked = tracked?.filter((t) => !t.partial) ?? [];
	const avgWorked = fullTracked.length
		? fullTracked.reduce((n, t) => n + t.workedMinutes, 0) / fullTracked.length
		: undefined;
	const balance = tracked
		? tracked.reduce((n, t) => n + t.workedMinutes - t.targetMinutes, 0)
		: undefined;
	const oldestLocal = localOnly.data?.[0];

	return (
		<div className="space-y-4">
			<SourceNote query={worked} name="Crewmeister" what="tracked hours" />
			<StatTiles
				loading={!commits}
				tiles={[
					{
						label: "Commits",
						value: String(commits?.count ?? 0),
						note: local.data ? "pushed and local" : "pushed",
					},
					{
						label: "Outside your workday",
						value: percent(commits?.outside),
						note: "of commits, incl. weekends",
					},
					{
						label: "Tracked per week",
						value: avgWorked === undefined ? "–" : formatDuration(avgWorked),
						note: "Crewmeister, full weeks",
					},
					{
						label: "Over / under target",
						value:
							balance === undefined
								? "–"
								: `${balance >= 0 ? "+" : "−"}${formatDuration(Math.abs(balance))}`,
						note: "in the period, up to today",
					},
					{
						label: "Only on this computer",
						value: String(
							localOnly.data?.reduce((n, r) => n + r.commits.length, 0) ?? 0,
						),
						note: "commits on no remote",
					},
					{
						label: "Oldest unpushed",
						value: oldestLocal
							? formatRelative(oldestLocal.oldest.toISOString(), now.getTime())
							: "–",
						note: oldestLocal?.name ?? "nothing waiting",
					},
				]}
			/>
			<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<Panel
					title="When you commit"
					icon={GitCommitHorizontal}
					hint="commits per weekday and hour"
				>
					{commits && (
						<HourHeatmap
							grid={commits.grid}
							label="Your commits per weekday and hour"
							format={(n) => `${n} commit${n === 1 ? "" : "s"}`}
							hours={[
								Math.floor(workday.start / 60),
								Math.ceil(workday.end / 60),
							]}
						/>
					)}
					{!hasLocal ? null : repos.length === 0 ? (
						<p className="mt-2 text-xs text-muted-foreground">
							Add folders in{" "}
							<Link to="/local" className="underline">
								Local
							</Link>{" "}
							to count commits you haven't pushed too.
						</p>
					) : null}
				</Panel>
				<Panel
					title="Work only on this computer"
					icon={GitBranch}
					hint="commits on no remote branch"
				>
					{!hasLocal ? (
						<p className="text-sm text-muted-foreground">
							Available in the desktop app.
						</p>
					) : localOnly.data && localOnly.data.length > 0 ? (
						<ul className="space-y-2 text-sm">
							{localOnly.data.map((r) => (
								<li key={r.repo} className="flex items-baseline gap-2">
									<span className="min-w-0 flex-1 truncate" title={r.repo}>
										{r.name}
									</span>
									<span className="shrink-0 text-xs tabular-nums text-muted-foreground">
										{r.commits.length} commit{r.commits.length === 1 ? "" : "s"}{" "}
										· oldest{" "}
										{formatRelative(r.oldest.toISOString(), now.getTime())}
									</span>
								</li>
							))}
						</ul>
					) : (
						<p className="text-sm text-muted-foreground">
							{repos.length === 0
								? "No local folders in this context."
								: localOnly.isPending
									? "Looking…"
									: "Everything is pushed."}
						</p>
					)}
				</Panel>
			</div>
			<div
				className={`grid gap-4 ${tracked ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}
			>
				{tracked && (
					<Panel title="Tracked time" icon={Clock} hint="Crewmeister, per week">
						<Bars
							label="Tracked working time per week"
							bars={tracked.map((t) => ({
								key: t.week.key,
								label: t.week.label,
								value: t.workedMinutes,
								partial: t.partial,
							}))}
							format={formatDuration}
						/>
					</Panel>
				)}
				<Panel
					title="In meetings"
					icon={Clock}
					hint="from your calendars, per week"
				>
					{trends && (
						<Bars
							label="Meeting time per week"
							bars={trends.map((t) => ({
								key: t.week.key,
								label: t.week.label,
								value: t.stats.meetingMinutes,
								partial: t.partial,
							}))}
							format={formatDuration}
						/>
					)}
				</Panel>
				<Panel title="Focus time" icon={Clock} hint="1h+ blocks, per week">
					{trends && (
						<Bars
							label="Focus time per week"
							bars={trends.map((t) => ({
								key: t.week.key,
								label: t.week.label,
								value: t.stats.focusMinutes,
								partial: t.partial,
							}))}
							format={formatDuration}
						/>
					)}
				</Panel>
			</div>
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<Info className="size-3.5" />
				Commits pushed to GitHub plus the ones in your local repositories
				(authored with their git email), each counted once. Times are when you
				wrote them, in your time zone.
			</p>
		</div>
	);
}
