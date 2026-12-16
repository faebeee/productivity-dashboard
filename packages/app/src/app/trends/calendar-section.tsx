import type { CalendarEvent } from "@dashboard/core/calendar-event";
import { CalendarClock, Grid3x3, Puzzle, Repeat, Users } from "lucide-react";
import { useMemo } from "react";
import { Bars } from "#/components/charts/bars";
import { HourHeatmap } from "#/components/charts/heatmap";
import { RankedBars } from "#/components/charts/ranked-bars";
import { formatDuration } from "#/lib/time";
import type { Week } from "#/lib/weeks";
import {
	fragmentation,
	meetingHeatmap,
	meetingPeople,
	recurringMeetings,
} from "./calendar-insights";
import { Panel, StatTiles } from "./section-kit";

/**
 * Calendar: when your meetings are, which standing meetings cost the most,
 * who you meet, and how broken up your days are.
 */
export function CalendarSection({
	events,
	weeks,
	now,
	workday,
}: {
	events: readonly CalendarEvent[] | undefined;
	weeks: readonly Week[];
	now: Date;
	workday: { start: number; end: number };
}) {
	const from = weeks[0]?.from ?? now;
	const to = weeks.at(-1)?.to ?? now;
	// Weeks that already started, for per-week averages (the running one counts in part).
	const span = weeks.filter((w) => w.from <= now).length || 1;
	const data = useMemo(() => {
		if (!events) return undefined;
		const range = { from, to, now };
		return {
			heatmap: meetingHeatmap(events, range, span),
			recurring: recurringMeetings(events, range, span),
			people: meetingPeople(events, range),
			fragments: fragmentation(events, weeks, now, workday),
		};
	}, [events, from, to, now, span, weeks, workday]);

	const full = data?.fragments.filter((f) => !f.partial) ?? [];
	const avg = (pick: (f: (typeof full)[number]) => number) =>
		full.length ? full.reduce((n, f) => n + pick(f), 0) / full.length : 0;
	const meetingMinutesPerWeek = data
		? data.heatmap.flat().reduce((n, m) => n + m, 0)
		: 0;
	const recurringPerWeek = data
		? data.recurring.reduce((n, r) => n + r.minutesPerWeek, 0)
		: 0;

	return (
		<div className="space-y-4">
			<StatTiles
				loading={!data}
				tiles={[
					{
						label: "Meetings per week",
						value: formatDuration(meetingMinutesPerWeek),
						note: "average",
					},
					{
						label: "Standing meetings",
						value: formatDuration(recurringPerWeek),
						note: `per week, ${data?.recurring.length ?? 0} series`,
					},
					{
						label: "Focus blocks per week",
						value: String(Math.round(avg((f) => f.focusBlocks) * 10) / 10),
						note: "1h+ without meetings",
					},
					{
						label: "Longest block",
						value: formatDuration(avg((f) => f.longestMinutes)),
						note: "per week, average",
					},
					{
						label: "Scattered time",
						value: formatDuration(avg((f) => f.scatteredMinutes)),
						note: "per week, in gaps under 1h",
					},
					{
						label: "People you meet",
						value: String(data?.people.length ?? 0),
						note: "in meetings of up to 12",
					},
				]}
			/>
			<div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<div className="grid gap-4">
					<Panel
						title="When your meetings are"
						icon={Grid3x3}
						hint="minutes per hour, average week"
					>
						{data ? (
							<HourHeatmap
								grid={data.heatmap}
								label="Meeting minutes per weekday and hour, average week"
								format={(m) => (m === 0 ? "free" : `${m} min of meetings`)}
								hours={[
									Math.floor(workday.start / 60),
									Math.ceil(workday.end / 60),
								]}
							/>
						) : null}
					</Panel>
					<Panel
						title="How broken up your days are"
						icon={Puzzle}
						hint="workdays, Monday to Friday"
					>
						{data && (
							<div className="grid gap-6 sm:grid-cols-2">
								<div>
									<p className="mb-2 text-xs text-muted-foreground">
										Focus blocks (1h+) per week
									</p>
									<Bars
										label="Focus blocks of an hour or more per week"
										bars={data.fragments.map((f) => ({
											key: f.week.key,
											label: f.week.label,
											value: f.focusBlocks,
											partial: f.partial,
										}))}
										format={(v) => `${v} block${v === 1 ? "" : "s"}`}
									/>
								</div>
								<div>
									<p className="mb-2 text-xs text-muted-foreground">
										Free time in gaps under 1h
									</p>
									<Bars
										label="Free time in gaps under an hour per week"
										bars={data.fragments.map((f) => ({
											key: f.week.key,
											label: f.week.label,
											value: f.scatteredMinutes,
											partial: f.partial,
										}))}
										format={formatDuration}
									/>
								</div>
							</div>
						)}
					</Panel>
				</div>
				<div className="grid gap-4">
					<Panel
						title="Standing meetings"
						icon={Repeat}
						hint="cost per week, biggest first"
					>
						{data && (
							<RankedBars
								label="Recurring meetings by time per week"
								bars={data.recurring.map((r) => ({
									key: r.key,
									label: r.title,
									value: r.minutesPerWeek,
									detail: `${r.occurrences} times${r.people ? ` · ${r.people} other${r.people === 1 ? "" : "s"}` : ""}`,
								}))}
								format={(m) => `${formatDuration(m)}/wk`}
								empty="No meeting came back more than twice in this period."
							/>
						)}
					</Panel>
					<Panel title="Who you meet" icon={Users} hint="hours together">
						{data && (
							<RankedBars
								label="People by meeting time with you"
								bars={data.people.map((p) => ({
									key: p.email,
									label: p.name,
									title: `${p.name} <${p.email}>`,
									value: p.minutes,
									detail: `${p.meetings} meeting${p.meetings === 1 ? "" : "s"}`,
								}))}
								format={formatDuration}
								empty="No meetings with other people in this period."
							/>
						)}
					</Panel>
				</div>
			</div>
			<p className="flex items-center gap-1.5 text-xs text-muted-foreground">
				<CalendarClock className="size-3.5" />
				From your calendars: meetings that already happened, all-day events left
				out. A meeting on two calendars counts once.
			</p>
		</div>
	);
}
