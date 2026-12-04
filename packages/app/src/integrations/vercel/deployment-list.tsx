import { Badge } from "@dashboard/ui/components/badge";
import { cn } from "@dashboard/ui/lib/utils";
import {
	CircleCheck,
	CircleMinus,
	CircleX,
	Clock,
	Loader2,
} from "lucide-react";
import type { ComponentType } from "react";
import { formatRelative } from "#/lib/time";
import type { DeploymentState, VercelDeployment } from "./mapper";

const STATE: Record<
	DeploymentState,
	{
		icon: ComponentType<{ className?: string }>;
		className: string;
		label: string;
	}
> = {
	queued: { icon: Clock, className: "text-muted-foreground", label: "Queued" },
	building: {
		icon: Loader2,
		className: "text-amber-600 dark:text-amber-400 animate-spin",
		label: "Building",
	},
	ready: {
		icon: CircleCheck,
		className: "text-emerald-600 dark:text-emerald-400",
		label: "Ready",
	},
	error: { icon: CircleX, className: "text-destructive", label: "Failed" },
	canceled: {
		icon: CircleMinus,
		className: "text-muted-foreground",
		label: "Canceled",
	},
};

/** "1m 12s", "48s". */
function formatBuildTime(ms: number): string {
	const s = Math.round(ms / 1000);
	return s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
}

export function DeploymentList({
	deployments,
}: {
	deployments: VercelDeployment[];
}) {
	return (
		<ul className="divide-y divide-border">
			{deployments.map((d) => (
				<li key={d.id}>
					<DeploymentRow deployment={d} />
				</li>
			))}
		</ul>
	);
}

/** Optional heading, then the rows; nothing when empty. */
export function DeploymentSection({
	title,
	deployments,
}: {
	title: string;
	deployments: VercelDeployment[];
}) {
	if (deployments.length === 0) return null;
	return (
		<section aria-label={title}>
			<h3 className="sticky top-0 z-10 bg-card px-1 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wide">
				{title}
			</h3>
			<DeploymentList deployments={deployments} />
		</section>
	);
}

function DeploymentRow({ deployment: d }: { deployment: VercelDeployment }) {
	const state = STATE[d.state];
	const Icon = state.icon;
	return (
		<a
			href={d.url}
			target="_blank"
			rel="noreferrer"
			className="group flex items-start gap-3 rounded-md px-1 py-2.5 text-inherit no-underline hover:bg-accent/60"
		>
			<span
				className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-muted"
				title={state.label}
			>
				<Icon className={cn("size-4", state.className)} />
				<span className="sr-only">{state.label}</span>
			</span>
			<div className="min-w-0 flex-1">
				<div className="flex min-w-0 items-center gap-2">
					<p className="truncate text-sm font-medium text-foreground group-hover:underline underline-offset-2">
						{d.project}
					</p>
					<Badge
						variant={d.isProduction ? "default" : "secondary"}
						className="shrink-0"
					>
						{d.environment}
					</Badge>
				</div>
				{d.commitMessage && (
					<p className="mt-0.5 truncate text-xs text-foreground/80">
						{d.commitMessage}
					</p>
				)}
				<div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
					{d.branch && (
						<>
							<span className="truncate">{d.branch}</span>
							<span aria-hidden>·</span>
						</>
					)}
					{d.creator && (
						<>
							<span className="truncate">{d.creator}</span>
							<span aria-hidden>·</span>
						</>
					)}
					<span className="shrink-0">{formatRelative(d.createdAt)}</span>
					{d.durationMs !== undefined && (
						<>
							<span aria-hidden>·</span>
							<span className="shrink-0">{formatBuildTime(d.durationMs)}</span>
						</>
					)}
				</div>
			</div>
		</a>
	);
}
