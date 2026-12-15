import { cn } from "@dashboard/ui/lib/utils";
import {
	CircleAlert,
	CircleCheck,
	CircleDashed,
	CirclePause,
	CircleX,
} from "lucide-react";
import type { ComponentType } from "react";
import { formatRelative } from "#/lib/time";
import {
	formatSpan,
	type MonitorStatus,
	type UptimeIncident,
	type UptimeMonitor,
} from "./mapper";

const STATUS: Record<
	MonitorStatus,
	{
		icon: ComponentType<{ className?: string }>;
		className: string;
		label: string;
	}
> = {
	down: { icon: CircleX, className: "text-destructive", label: "Down" },
	looks_down: {
		icon: CircleAlert,
		className: "text-amber-600 dark:text-amber-400",
		label: "Looks down",
	},
	up: {
		icon: CircleCheck,
		className: "text-emerald-600 dark:text-emerald-400",
		label: "Up",
	},
	pending: {
		icon: CircleDashed,
		className: "text-muted-foreground",
		label: "Not checked yet",
	},
	paused: {
		icon: CirclePause,
		className: "text-muted-foreground",
		label: "Paused",
	},
};

/** "99.98%", "100%", "87.5%". */
export function formatUptime(percent: number): string {
	if (percent >= 100) return "100%";
	const digits = percent >= 99 ? 2 : 1;
	return `${Math.floor(percent * 10 ** digits) / 10 ** digits}%`;
}

/** "HEARTBEAT" → "Heartbeat monitor"; what's shown when there's no URL. */
function typeLabel(type: string | null): string | null {
	if (!type) return null;
	const words = type.toLowerCase().replaceAll("_", " ");
	return `${words[0]?.toUpperCase()}${words.slice(1)} monitor`;
}

function StatusIcon({ status }: { status: MonitorStatus }) {
	const { icon: Icon, className, label } = STATUS[status];
	return (
		<span
			className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-muted"
			title={label}
		>
			<Icon className={cn("size-4", className)} />
			<span className="sr-only">{label}</span>
		</span>
	);
}

const rowClass =
	"group flex items-start gap-3 rounded-md px-1 py-2.5 text-inherit no-underline hover:bg-accent/60";

export function MonitorList({
	monitors,
	now = new Date(),
}: {
	monitors: readonly UptimeMonitor[];
	now?: Date;
}) {
	return (
		<ul className="divide-y divide-border">
			{monitors.map((m) => (
				<li key={m.id}>
					<a href={m.url} target="_blank" rel="noreferrer" className={rowClass}>
						<StatusIcon status={m.status} />
						<div className="min-w-0 flex-1">
							<div className="flex min-w-0 items-baseline gap-2">
								<p className="truncate text-sm font-medium text-foreground underline-offset-2 group-hover:underline">
									{m.name}
								</p>
								{m.uptime24h !== null && (
									<span
										className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums"
										title="Uptime in the last 24 hours"
									>
										{formatUptime(m.uptime24h)}
									</span>
								)}
							</div>
							<p className="mt-0.5 truncate text-xs text-muted-foreground">
								{m.downSince
									? `${STATUS[m.status].label} for ${formatSpan(m.downSince, now)}${m.reason ? `: ${m.reason}` : ""}`
									: (m.target ?? typeLabel(m.type) ?? STATUS[m.status].label)}
							</p>
						</div>
					</a>
				</li>
			))}
		</ul>
	);
}

export function IncidentList({
	incidents,
}: {
	incidents: readonly UptimeIncident[];
}) {
	return (
		<ul className="divide-y divide-border">
			{incidents.map((i) => {
				const ongoing = i.resolvedAt === null;
				return (
					<li key={i.id}>
						<a
							href={i.url}
							target="_blank"
							rel="noreferrer"
							className={rowClass}
						>
							<StatusIcon status={ongoing ? "down" : "up"} />
							<div className="min-w-0 flex-1">
								<p className="truncate text-sm font-medium text-foreground underline-offset-2 group-hover:underline">
									{i.monitorName}
								</p>
								<p className="mt-0.5 truncate text-xs text-muted-foreground">
									{[
										i.reason,
										ongoing
											? `Ongoing since ${formatRelative(i.startedAt)}`
											: `${formatRelative(i.startedAt)}, for ${formatSpan(i.startedAt, new Date(i.resolvedAt ?? i.startedAt))}`,
									]
										.filter(Boolean)
										.join(" · ")}
								</p>
							</div>
						</a>
					</li>
				);
			})}
		</ul>
	);
}
