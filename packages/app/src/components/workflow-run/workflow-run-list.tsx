import { cn } from "@dashboard/ui/lib/utils";
import { CircleCheck, CircleMinus, CircleX, Loader2 } from "lucide-react";
import type { ComponentType } from "react";
import type { WorkflowRun } from "#/integrations/github/mapper";
import { formatRelative } from "#/lib/time";

type RunDisplayState = "running" | "success" | "failure" | "neutral";

const STATE: Record<
	RunDisplayState,
	{ icon: ComponentType<{ className?: string }>; className: string }
> = {
	running: {
		icon: Loader2,
		className: "text-amber-600 dark:text-amber-400 animate-spin",
	},
	success: {
		icon: CircleCheck,
		className: "text-emerald-600 dark:text-emerald-400",
	},
	failure: { icon: CircleX, className: "text-destructive" },
	neutral: { icon: CircleMinus, className: "text-muted-foreground" },
};

/** Run status/conclusion → one of four display states. */
function displayState(run: WorkflowRun): RunDisplayState {
	if (run.status !== "completed") return "running";
	switch (run.conclusion) {
		case "success":
			return "success";
		case "failure":
		case "timed_out":
		case "action_required":
		case "startup_failure":
			return "failure";
		default:
			return "neutral"; // skipped, cancelled, neutral, stale
	}
}

interface WorkflowRunListProps {
	running: WorkflowRun[];
	recent: WorkflowRun[];
}

/** Currently running Actions, then recently completed ones. */
export function WorkflowRunList({ running, recent }: WorkflowRunListProps) {
	return (
		<div className="space-y-3 py-1">
			{running.length > 0 && (
				<WorkflowRunSection title="Running" runs={running} />
			)}
			{recent.length > 0 && <WorkflowRunSection title="Recent" runs={recent} />}
			{running.length === 0 && recent.length === 0 && (
				<p className="py-6 text-center text-sm text-muted-foreground">
					No workflow runs.
				</p>
			)}
		</div>
	);
}

function WorkflowRunSection({
	title,
	runs,
}: {
	title: string;
	runs: WorkflowRun[];
}) {
	return (
		<section aria-label={title}>
			<h3 className="sticky top-0 z-10 bg-card px-1 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
				{title}
			</h3>
			<ul className="divide-y divide-border">
				{runs.map((run) => (
					<li key={run.id}>
						<WorkflowRunRow run={run} />
					</li>
				))}
			</ul>
		</section>
	);
}

function WorkflowRunRow({ run }: { run: WorkflowRun }) {
	const state = STATE[displayState(run)];
	const Icon = state.icon;
	return (
		<a
			href={run.url}
			target="_blank"
			rel="noreferrer"
			className="group flex items-start gap-3 rounded-md px-1 py-2.5 text-inherit no-underline hover:bg-accent/60"
		>
			<span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-muted">
				<Icon className={cn("size-4", state.className)} />
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate text-sm font-medium text-foreground group-hover:underline underline-offset-2">
					{run.name}
				</p>
				<div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
					<span className="truncate">{run.repo}</span>
					{run.branch && (
						<>
							<span aria-hidden>·</span>
							<span className="truncate">{run.branch}</span>
						</>
					)}
					<span aria-hidden>·</span>
					<span className="shrink-0">
						{formatRelative(run.startedAt ?? run.updatedAt)}
					</span>
				</div>
			</div>
		</a>
	);
}
