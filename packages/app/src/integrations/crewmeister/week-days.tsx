import { Button } from "@dashboard/ui/components/button";
import { cn } from "@dashboard/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { OverviewSection } from "#/components/overview-kit/overview-kit";
import { formatDuration, localDayKey } from "#/lib/time";
import { crewmeisterQueries } from "./queries";
import { type CrewmeisterWeek, shiftDay, weekStart } from "./service";

const weekday = (day: string) =>
	new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
		weekday: "short",
	});
const dateLabel = (day: string) =>
	new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
	});

/** Pure: "+32m", "−1h 5m", or "±0" (worked against target). */
export function formatDifference(minutes: number): string {
	const rounded = Math.round(minutes);
	if (rounded === 0) return "±0";
	return `${rounded > 0 ? "+" : "−"}${formatDuration(Math.abs(rounded))}`;
}

/**
 * How much you worked each day of a week, against your target, with
 * absences. Arrows browse earlier weeks.
 */
export function CrewmeisterWeekDays() {
	const thisMonday = weekStart(localDayKey(Date.now()));
	const [monday, setMonday] = useState(thisMonday);
	const current = monday === thisMonday;
	const query = useQuery(crewmeisterQueries.week(monday, current));
	const title = current
		? "This week"
		: monday === shiftDay(thisMonday, -7)
			? "Last week"
			: `Week of ${dateLabel(monday)}`;

	return (
		<OverviewSection
			title={`Day by day · ${title}`}
			icon={CalendarDays}
			query={query}
			actions={
				<div className="flex items-center gap-0.5">
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label="Previous week"
						onClick={() => setMonday(shiftDay(monday, -7))}
					>
						<ChevronLeft />
					</Button>
					{!current && (
						<Button
							variant="ghost"
							size="xs"
							onClick={() => setMonday(thisMonday)}
						>
							This week
						</Button>
					)}
					<Button
						variant="ghost"
						size="icon-xs"
						aria-label="Next week"
						disabled={current}
						onClick={() => setMonday(shiftDay(monday, 7))}
					>
						<ChevronRight />
					</Button>
				</div>
			}
		>
			{(week) => <WeekTable week={week} />}
		</OverviewSection>
	);
}

function WeekTable({ week }: { week: CrewmeisterWeek }) {
	// One scale for the week, so days compare; the target shows as a tick.
	const max = Math.max(
		60,
		...week.days.map((d) => Math.max(d.workedMinutes, d.targetMinutes)),
	);
	const pct = (minutes: number) => `${(minutes / max) * 100}%`;
	// Weekends only when something happened on them.
	const days = week.days.filter(
		(d, i) => i < 5 || d.workedMinutes > 0 || d.targetMinutes > 0 || d.absence,
	);

	return (
		<table className="w-full text-sm tabular-nums">
			<caption className="sr-only">
				Worked time per day against your target
			</caption>
			<thead className="sr-only">
				<tr>
					<th scope="col">Day</th>
					<th scope="col">Worked, as a bar</th>
					<th scope="col">Worked</th>
					<th scope="col">Against target</th>
				</tr>
			</thead>
			<tbody>
				{days.map((day) => (
					<tr
						key={day.date}
						className={cn(
							"border-b last:border-b-0",
							day.isFuture && "text-muted-foreground",
						)}
					>
						<th
							scope="row"
							className="w-32 whitespace-nowrap py-2 pr-3 text-left font-normal"
						>
							<span className={cn(day.isToday && "font-semibold")}>
								{weekday(day.date)}
							</span>{" "}
							<span className="text-xs text-muted-foreground">
								{dateLabel(day.date)}
							</span>
						</th>
						<td className="py-2 pr-3">
							{day.absence && !day.halfDay ? (
								<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs">
									{day.absence}
								</span>
							) : (
								<div
									className="relative h-2 rounded-full bg-muted"
									title={
										day.targetMinutes
											? `Target ${formatDuration(day.targetMinutes)}`
											: undefined
									}
								>
									<div
										className={cn(
											"chart-bar h-2 rounded-full bg-primary/80",
											day.isToday && week.current && "bg-primary/55",
										)}
										style={{ width: pct(day.workedMinutes) }}
									/>
									{day.targetMinutes > 0 && (
										<div
											aria-hidden
											className="absolute -top-1 h-4 w-0.5 rounded-full bg-foreground/50"
											style={{ left: `calc(${pct(day.targetMinutes)} - 1px)` }}
										/>
									)}
								</div>
							)}
						</td>
						<td className="w-24 py-2 text-right">
							{day.isFuture && day.workedMinutes === 0
								? "–"
								: formatDuration(day.workedMinutes)}
							{day.isToday && week.current && (
								<span className="block text-[10px] text-muted-foreground">
									so far
								</span>
							)}
							{day.halfDay && day.absence && (
								<span className="block text-[10px] text-muted-foreground">
									½ {day.absence}
								</span>
							)}
						</td>
						<td className="w-20 py-2 text-right text-xs text-muted-foreground">
							{day.targetMinutes > 0 && !day.isFuture && !day.isToday
								? formatDifference(day.workedMinutes - day.targetMinutes)
								: ""}
						</td>
					</tr>
				))}
			</tbody>
			<tfoot>
				<tr className="border-t font-medium">
					<th scope="row" className="py-2 text-left">
						Total
					</th>
					<td className="py-2 pr-3 text-xs font-normal text-muted-foreground">
						{week.targetMinutes > 0 &&
							`target ${formatDuration(week.targetMinutes)}${week.current ? " up to today" : ""}`}
					</td>
					<td className="py-2 text-right">
						{formatDuration(week.workedMinutes)}
					</td>
					<td className="py-2 text-right text-xs font-normal text-muted-foreground">
						{week.targetMinutes > 0 && (
							<span
								title={
									week.current
										? "Days before today against their target"
										: undefined
								}
							>
								{formatDifference(week.differenceMinutes)}
							</span>
						)}
					</td>
				</tr>
			</tfoot>
		</table>
	);
}
