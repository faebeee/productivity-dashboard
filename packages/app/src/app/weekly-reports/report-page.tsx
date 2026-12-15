import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	BarChart3,
	CircleAlert,
	CircleDot,
	FolderGit2,
	History,
	Lock,
	NotebookPen,
	OctagonAlert,
	Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Bars } from "#/components/charts/bars";
import { Segmented } from "#/components/segmented/segmented";
import { useSources } from "#/components/source-kit/source-context";
import { ListSkeleton } from "#/components/widget-kit/query-state";
import { CopyButton } from "#/features/ai-summary/components/ai-summary-parts";
import type { StandupFormat } from "#/lib/standup";
import { formatDuration } from "#/lib/time";
import { getLlmProvider } from "#/llm/registry";
import { Card } from "../daily-review/review-card";
import { PageHeader } from "../shell/app-shell";
import { ProjectList } from "../weekly-review/project-list";
import { weeklyReportQueries } from "./queries";
import { snapshotText, type WeeklyReportSnapshot } from "./snapshot";

const FORMATS: { value: StandupFormat; label: string }[] = [
	{ value: "markdown", label: "Markdown" },
	{ value: "slack", label: "Slack" },
	{ value: "plain", label: "Plain text" },
];

const stamp = new Intl.DateTimeFormat(undefined, {
	weekday: "short",
	day: "numeric",
	month: "short",
	hour: "2-digit",
	minute: "2-digit",
});

/** One saved weekly report, read-only. */
export function ReportPage({ reportId }: { reportId: string }) {
	const report = useQuery(weeklyReportQueries.detail(reportId));

	const back = (
		<Link
			to="/reports"
			className="inline-flex items-center gap-1 text-xs text-muted-foreground no-underline hover:text-foreground"
		>
			<ArrowLeft className="size-3.5" />
			All reports
		</Link>
	);

	if (report.isPending) return <ListSkeleton />;
	if (!report.data)
		return (
			<div className="space-y-3">
				{back}
				<p className="text-sm text-muted-foreground">
					{report.isError
						? "This report couldn't be read."
						: "There's no such report."}
				</p>
			</div>
		);

	const { snapshot, createdAt } = report.data;
	return (
		<div className="space-y-4">
			{back}
			<PageHeader
				title={snapshot.title}
				description={`Saved ${stamp.format(createdAt)}, ${coverage(snapshot)}.`}
			/>
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<Lock className="size-3.5" />
				Saved reports stay as they were: later activity doesn't change them.
			</p>
			<MissingSources ids={snapshot.missingSources} />
			<SavedReport snapshot={snapshot} />
		</div>
	);
}

/** "covering the whole week" or "covering your week up to Fri, 18 Dec, 16:00". */
function coverage(snapshot: WeeklyReportSnapshot): string {
	const until = new Date(snapshot.coveredUntil);
	return until.getTime() >= Date.parse(snapshot.to)
		? "covering the whole week"
		: `covering your week up to ${stamp.format(until)}`;
}

function MissingSources({ ids }: { ids: readonly string[] }) {
	const sources = useSources();
	if (ids.length === 0) return null;
	return (
		<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
			<CircleAlert className="size-3.5 text-destructive" />
			Couldn't be read when it was saved, so its work is missing:{" "}
			{ids.map((id) => sources[id]?.name ?? id).join(", ")}.
		</p>
	);
}

function Lines({ lines, empty }: { lines: readonly string[]; empty: string }) {
	if (lines.length === 0)
		return <p className="text-sm text-muted-foreground">{empty}</p>;
	return (
		<ul className="list-disc space-y-1 pl-5 text-sm">
			{lines.map((line, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: lines can repeat
				<li key={i}>{line}</li>
			))}
		</ul>
	);
}

function SavedReport({ snapshot }: { snapshot: WeeklyReportSnapshot }) {
	const [format, setFormat] = useState<StandupFormat>("markdown");
	const { stats } = snapshot;
	const text = snapshotText(snapshot, format);
	const tiles: { label: string; value: string }[] = [
		{ label: "PRs merged", value: String(stats.merged) },
		{ label: "Reviews", value: String(stats.reviewed) },
		{ label: "Issues resolved", value: String(stats.resolved) },
		{ label: "Commits", value: String(stats.commits) },
		{ label: "In meetings", value: formatDuration(stats.meetingMinutes) },
		{ label: "Focus time", value: formatDuration(stats.focusMinutes) },
	];

	return (
		<>
			<div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
				{tiles.map((tile) => (
					<div
						key={tile.label}
						className="min-w-0 rounded-xl border bg-card p-4 shadow-xs"
					>
						<p className="text-xs font-medium text-muted-foreground">
							{tile.label}
						</p>
						<p className="mt-2 truncate font-display text-2xl font-semibold tracking-tight tabular-nums">
							{tile.value}
						</p>
					</div>
				))}
			</div>

			<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<div className="grid gap-4">
					<Card title="Highlights" icon={History}>
						<Lines
							lines={snapshot.highlights}
							empty="Nothing was recorded for this week."
						/>
					</Card>
					{snapshot.open.length > 0 && (
						<Card title="Still open" icon={CircleDot}>
							<Lines lines={snapshot.open} empty="" />
						</Card>
					)}
					{snapshot.blockers.length > 0 && (
						<Card title="Blockers" icon={OctagonAlert}>
							<Lines lines={snapshot.blockers} empty="" />
						</Card>
					)}
					<Card
						title="Report"
						icon={NotebookPen}
						action={
							<div className="flex items-center gap-2">
								<Segmented
									label="Format"
									options={FORMATS}
									value={format}
									onChange={setFormat}
								/>
								<CopyButton text={text} />
							</div>
						}
					>
						<pre className="max-h-80 overflow-auto rounded-md bg-muted/50 p-3 font-mono text-xs whitespace-pre-wrap select-all">
							{text}
						</pre>
					</Card>
				</div>

				<div className="grid gap-4">
					{snapshot.ai && (
						<Card
							title="AI weekly summary"
							icon={Sparkles}
							action={<CopyButton text={snapshot.ai.text} />}
						>
							<div className="space-y-1">
								<div className="max-h-96 overflow-auto rounded-md bg-muted/50 p-3 text-sm whitespace-pre-wrap select-text">
									{snapshot.ai.text}
								</div>
								<p className="text-xs text-muted-foreground">
									{getLlmProvider(snapshot.ai.providerId)?.label ??
										snapshot.ai.providerId}{" "}
									· {snapshot.ai.model} ·{" "}
									{stamp.format(new Date(snapshot.ai.createdAt))}
									{snapshot.ai.outdated
										? ". Written before the report was saved, so it may miss later work."
										: "."}
								</p>
							</div>
						</Card>
					)}
					<Card title="Output per day" icon={BarChart3}>
						<Bars
							label="Things you did per day"
							bars={snapshot.days}
							height={96}
							format={(v) => `${v} thing${v === 1 ? "" : "s"}`}
						/>
					</Card>
					<Card title="Projects" icon={FolderGit2}>
						<ProjectList projects={snapshot.projects} />
					</Card>
				</div>
			</div>
		</>
	);
}
