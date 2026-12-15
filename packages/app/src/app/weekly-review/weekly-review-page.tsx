import { Button } from "@dashboard/ui/components/button";
import {
	BarChart3,
	Check,
	ClipboardCopy,
	FolderGit2,
	History,
	NotebookPen,
	Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Bars } from "#/components/charts/bars";
import { Segmented } from "#/components/segmented/segmented";
import { QueryState } from "#/components/widget-kit/query-state";
import { SourceErrors } from "#/components/widget-kit/source-errors";
import {
	AiSummaryActions,
	AiSummaryBody,
} from "#/features/ai-summary/components/ai-summary-parts";
import { useAiSummary } from "#/features/ai-summary/use-ai-summary";
import type { StandupFormat } from "#/lib/standup";
import { formatDuration } from "#/lib/time";
import { Card } from "../daily-review/review-card";
import { summaryUserPrompt } from "../daily-review/summary-prompt";
import {
	statLines,
	type WeekRange,
	weeklyReport,
	weeklySystemPrompt,
	weekRange,
} from "./build-week";
import { ProjectList } from "./project-list";
import { useWeekData } from "./use-week-data";

const RANGES: { value: WeekRange; label: string }[] = [
	{ value: "this_week", label: "This week" },
	{ value: "last_week", label: "Last week" },
];

const FORMATS: { value: StandupFormat; label: string }[] = [
	{ value: "markdown", label: "Markdown" },
	{ value: "slack", label: "Slack" },
	{ value: "plain", label: "Plain text" },
];

/**
 * Weekly review: your week in numbers, per day and per project, the
 * highlights, and a report to copy (or let the AI write) for a 1:1 or a
 * status update. Composes Activity, the calendars, Today and Waiting.
 */
export function WeeklyReviewPage() {
	const [range, setRange] = useState<WeekRange>("this_week");
	const [format, setFormat] = useState<StandupFormat>("markdown");
	const [copied, setCopied] = useState(false);
	// Fixed per range so the query keys stay stable while the page is open.
	const { week, title, running } = useMemo(
		() => weekRange(range, new Date()),
		[range],
	);
	const now = useMemo(
		() => new Date(Math.min(Date.now(), week.to.getTime())),
		[week],
	);

	const { activity, review, projects, stats, days, loading, errors } =
		useWeekData({ week, now, running });
	const report = weeklyReport({
		title,
		stats,
		done: review.done,
		open: review.today,
		blockers: review.blockers,
		format,
	});
	const ai = useAiSummary({
		scope: `week|${week.key}|${format}`,
		system: weeklySystemPrompt(format),
		prompt: summaryUserPrompt({
			periodTitle: title,
			review,
			notes: [],
			plannedTitle: "Still open",
			facts: statLines(stats),
		}),
		enabled: !loading,
	});

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(report);
			setCopied(true);
			setTimeout(() => setCopied(false), 1500);
		} catch {
			// clipboard unavailable: the preview is selectable
		}
	};

	const tiles: { label: string; value: string }[] = [
		{ label: "PRs merged", value: String(stats.merged) },
		{ label: "Reviews", value: String(stats.reviewed) },
		{ label: "Issues resolved", value: String(stats.resolved) },
		{ label: "Commits", value: String(stats.commits) },
		{ label: "In meetings", value: formatDuration(stats.meetingMinutes) },
		{ label: "Focus time", value: formatDuration(stats.focusMinutes) },
	];

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<Segmented
					label="Week"
					options={RANGES}
					value={range}
					onChange={setRange}
				/>
				<span className="text-xs text-muted-foreground">{title}</span>
			</div>

			<SourceErrors errors={errors} />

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
							{loading ? "…" : tile.value}
						</p>
					</div>
				))}
			</div>

			<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<div className="grid gap-4">
					<Card title="Highlights" icon={History}>
						<QueryState
							query={activity}
							isEmpty={() => review.done.lines.length === 0}
							emptyMessage="Nothing recorded for this week yet."
						>
							{() => (
								<ul className="list-disc space-y-1 pl-5 text-sm">
									{review.done.lines.map((line, i) => (
										// biome-ignore lint/suspicious/noArrayIndexKey: lines can repeat
										<li key={i}>{line}</li>
									))}
								</ul>
							)}
						</QueryState>
					</Card>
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
								<Button
									size="sm"
									className="h-7"
									onClick={copy}
									disabled={loading}
								>
									{copied ? <Check /> : <ClipboardCopy />}
									{copied ? "Copied" : "Copy"}
								</Button>
							</div>
						}
					>
						<pre className="max-h-80 overflow-auto rounded-md bg-muted/50 p-3 font-mono text-xs whitespace-pre-wrap select-all">
							{loading ? "Collecting…" : report}
						</pre>
					</Card>
				</div>

				<div className="grid gap-4">
					<Card
						title="AI weekly summary"
						icon={Sparkles}
						action={<AiSummaryActions state={ai} />}
					>
						<AiSummaryBody
							state={ai}
							pitch="Let a language model turn your week into a short status report."
							intro="Summarize this week: its activity, numbers, open items and blockers are sent to the provider."
							changed="Your week changed since this summary. Update it to include the changes."
						/>
					</Card>
					<Card title="Output per day" icon={BarChart3}>
						{loading ? (
							<p className="text-sm text-muted-foreground">Collecting…</p>
						) : (
							<Bars
								label="Things you did per day"
								bars={days}
								height={96}
								format={(v) => `${v} thing${v === 1 ? "" : "s"}`}
							/>
						)}
					</Card>
					<Card title="Projects" icon={FolderGit2}>
						<ProjectList projects={projects} />
					</Card>
				</div>
			</div>
		</div>
	);
}
