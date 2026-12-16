import { useQuery } from "@tanstack/react-query";
import { CalendarOff, Clock, Palmtree, Scale } from "lucide-react";
import {
	OverviewSection,
	StatGrid,
	StatTile,
} from "#/components/overview-kit/overview-kit";
import {
	clockHeadline,
	formatBalance,
} from "#/features/today/components/clock-status";
import { formatDuration } from "#/lib/time";
import { absenceSpan } from "./clock";
import { crewmeisterQueries } from "./queries";
import { CrewmeisterWeekDays } from "./week-days";

const STATE_LABELS: Record<string, string> = {
	REQUESTED: "Requested",
	PRE_APPROVED: "Pre-approved",
	APPROVED: "Approved",
};

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

export function CrewmeisterOverview() {
	const query = useQuery(crewmeisterQueries.overview());

	return (
		<div className="space-y-6">
			<StatGrid>
				<StatTile
					label="Today"
					icon={Clock}
					query={query}
					value={(r) => formatDuration(r.clock.workedMinutes)}
					hint={(r) =>
						r.clock.targetMinutes
							? `${clockHeadline(r.clock)} · target ${formatDuration(r.clock.targetMinutes)}`
							: clockHeadline(r.clock)
					}
				/>
				<StatTile
					label="This week"
					icon={Clock}
					query={query}
					value={(r) => formatDuration(r.week.workedMinutes)}
					hint={(r) =>
						r.week.targetMinutes > 0
							? `of ${formatDuration(r.week.targetMinutes)} target`
							: "Monday to today"
					}
				/>
				<StatTile
					label="Overtime balance"
					icon={Scale}
					query={query}
					value={(r) =>
						r.clock.balanceMinutes === null
							? "—"
							: formatBalance(r.clock.balanceMinutes)
					}
					hint={() => "As of the last finished day"}
				/>
				<StatTile
					label="Vacation left"
					icon={Palmtree}
					query={query}
					value={(r) =>
						r.vacationDaysLeft === null
							? "—"
							: days(Math.round(r.vacationDaysLeft * 10) / 10)
					}
					hint={(r) =>
						r.vacationDaysLeft === null
							? "Not available for your account"
							: "This year's entitlement"
					}
				/>
			</StatGrid>

			<CrewmeisterWeekDays />

			<OverviewSection
				title="Upcoming absences"
				icon={CalendarOff}
				query={query}
				count={(r) => r.upcoming.length}
				isEmpty={(r) => r.upcoming.length === 0}
				emptyMessage="No absences planned."
			>
				{(r) => (
					<ul className="divide-y">
						{r.upcoming.map((a) => (
							<li
								key={a.id}
								className="flex min-w-0 items-center gap-3 py-2 text-sm"
							>
								<span className="min-w-0 flex-1 truncate font-medium">
									{a.type}
								</span>
								<span className="whitespace-nowrap text-muted-foreground">
									{absenceSpan(a.span)} · {days(a.days)}
								</span>
								<span className="rounded-md bg-muted px-1.5 py-0.5 text-xs">
									{STATE_LABELS[a.state] ?? a.state}
								</span>
							</li>
						))}
					</ul>
				)}
			</OverviewSection>
		</div>
	);
}
