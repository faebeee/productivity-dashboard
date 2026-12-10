import type { ClockStatus } from "@dashboard/core/time-tracking";
import { cn } from "@dashboard/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { QueryState } from "#/components/widget-kit/query-state";
import {
	clockHeadline,
	formatBalance,
} from "#/features/today/components/clock-status";
import { formatDuration } from "#/lib/time";
import { crewmeisterQueries } from "./queries";

/** Pure: 8310 s → "2:18:30". */
export function formatCounter(seconds: number): string {
	const total = Math.max(0, Math.floor(seconds));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/**
 * Pure: worked seconds right now, from a status fetched at `fetchedAt`.
 * Only a running work span keeps counting.
 */
export function workedSecondsNow(
	status: ClockStatus,
	fetchedAt: number,
	now: number,
): number {
	const running = status.state === "working" ? (now - fetchedAt) / 1000 : 0;
	return status.workedMinutes * 60 + Math.max(0, running);
}

/** A clock that ticks once a second, only while `active`. */
function useNow(active: boolean): number {
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		if (!active) return;
		setNow(Date.now());
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [active]);
	return now;
}

const DOT: Record<ClockStatus["state"], string> = {
	working: "bg-emerald-500",
	break: "bg-amber-500",
	off: "bg-muted-foreground/40",
};

/** Today's running time counter: ticks while you're clocked in. */
export function ClockCounterWidget() {
	const query = useQuery(crewmeisterQueries.clock());
	const now = useNow(query.data?.state === "working");
	return (
		<QueryState query={query}>
			{(status) => {
				const target = status.targetMinutes ?? 0;
				const seconds = workedSecondsNow(status, query.dataUpdatedAt, now);
				return (
					<div className="flex h-full flex-col justify-center gap-1 px-2 py-1">
						<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
							<span
								className={cn(
									"inline-flex size-2 shrink-0 rounded-full",
									DOT[status.state],
								)}
							/>
							<span className="truncate">{clockHeadline(status)}</span>
						</p>
						<p
							className="font-display text-3xl font-semibold tracking-tight tabular-nums"
							aria-live="off"
						>
							{formatCounter(seconds)}
						</p>
						{target > 0 && (
							<div className="space-y-1">
								<div className="h-1.5 overflow-hidden rounded-full bg-muted">
									<div
										className="h-full rounded-full bg-emerald-500"
										style={{
											width: `${Math.min(100, (seconds / 60 / target) * 100)}%`,
										}}
									/>
								</div>
								<p className="text-xs text-muted-foreground tabular-nums">
									of {formatDuration(target)} target
								</p>
							</div>
						)}
					</div>
				);
			}}
		</QueryState>
	);
}

/** Your overtime balance: ahead (green) or behind (red). */
export function OvertimeBalanceWidget() {
	const query = useQuery(crewmeisterQueries.clock());
	return (
		<QueryState
			query={query}
			isEmpty={(status) => status.balanceMinutes === null}
			emptyMessage="No balance from Crewmeister yet."
		>
			{(status) => {
				const balance = status.balanceMinutes ?? 0;
				return (
					<div className="flex h-full flex-col justify-center gap-1 px-2 py-1">
						<p
							className={cn(
								"font-display text-3xl font-semibold tracking-tight tabular-nums",
								balance > 0 && "text-emerald-600 dark:text-emerald-400",
								balance < 0 && "text-destructive",
							)}
						>
							{formatBalance(balance)}
						</p>
						<p className="text-xs text-muted-foreground">
							{balance > 0
								? "Overtime, as of the last finished day"
								: balance < 0
									? "Behind target, as of the last finished day"
									: "Right on target"}
						</p>
					</div>
				);
			}}
		</QueryState>
	);
}
