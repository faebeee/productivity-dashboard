import type { ClockStatus } from "@dashboard/core/time-tracking";
import { cn } from "@dashboard/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Clock, ExternalLink } from "lucide-react";
import { useSource } from "#/components/source-kit/source-context";
import { SourceErrors } from "#/components/widget-kit/source-errors";
import { formatDuration } from "#/lib/time";
import { todayQueries } from "../queries";

const timeFormat = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
});

/** Pure: "+20h 54m" / "−2h" / "±0m". */
export function formatBalance(minutes: number): string {
	const rounded = Math.round(minutes);
	const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "±";
	return `${sign}${formatDuration(Math.abs(rounded))}`;
}

/** Pure: the headline for a clock status. */
export function clockHeadline(status: ClockStatus): string {
	const since = status.since
		? ` since ${timeFormat.format(new Date(status.since))}`
		: "";
	if (status.state === "working") return `Clocked in${since}`;
	if (status.state === "break") return `On a break${since}`;
	if (status.workedMinutes >= 1) return "Clocked out";
	return status.workingDay ? "Not clocked in yet" : "Day off";
}

const DOT: Record<ClockStatus["state"], string> = {
	working: "bg-emerald-500",
	break: "bg-amber-500",
	off: "bg-muted-foreground/40",
};

/**
 * One line per time tracker (e.g. Crewmeister): clocked in or not, hours
 * against today's target and the overtime balance. Renders nothing when
 * none is connected.
 */
export function ClockStatusStrip() {
	const query = useQuery(todayQueries.clock());
	if (!query.data || query.data.sourceCount === 0) return null;
	const { items, errors } = query.data;
	return (
		<div className="space-y-2">
			<SourceErrors errors={errors} />
			{items.map((status) => (
				<ClockLine key={status.source} status={status} />
			))}
		</div>
	);
}

function ClockLine({ status }: { status: ClockStatus }) {
	const source = useSource(status.source);
	const target = status.targetMinutes ?? 0;
	const progress =
		target > 0 ? Math.min(1, status.workedMinutes / target) : null;
	return (
		<section
			aria-label="Time tracking"
			className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-4 py-3 shadow-xs"
		>
			<div className="flex min-w-0 items-center gap-2">
				<span className="relative flex size-2.5 shrink-0">
					{status.state === "working" && (
						<span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/60 motion-reduce:hidden" />
					)}
					<span
						className={cn(
							"relative inline-flex size-2.5 rounded-full",
							DOT[status.state],
						)}
					/>
				</span>
				<Clock className="size-4 shrink-0 text-muted-foreground" />
				<span className="truncate text-sm font-semibold">
					{clockHeadline(status)}
				</span>
			</div>

			<div className="flex min-w-0 flex-1 items-center gap-3 text-xs text-muted-foreground">
				<span className="tabular-nums whitespace-nowrap">
					{formatDuration(status.workedMinutes)}
					{target > 0 && ` of ${formatDuration(target)}`}
				</span>
				{progress !== null && (
					<div
						role="progressbar"
						aria-label="Worked of today's target"
						aria-valuemin={0}
						aria-valuemax={100}
						aria-valuenow={Math.round(progress * 100)}
						className="h-1.5 min-w-16 max-w-48 flex-1 overflow-hidden rounded-full bg-muted"
					>
						<div
							className="h-full rounded-full bg-emerald-500 transition-[width]"
							style={{ width: `${progress * 100}%` }}
						/>
					</div>
				)}
				{status.balanceMinutes !== null && (
					<span className="tabular-nums whitespace-nowrap">
						Balance {formatBalance(status.balanceMinutes)}
					</span>
				)}
			</div>

			<a
				href={status.url}
				target="_blank"
				rel="noreferrer"
				className="inline-flex items-center gap-1 text-xs underline-offset-2 hover:underline"
			>
				Open {source?.name ?? "time tracking"}
				<ExternalLink className="size-3" />
			</a>
		</section>
	);
}
