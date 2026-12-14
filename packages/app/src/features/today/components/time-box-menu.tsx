import { type TodayItem, timeBoxOn } from "@dashboard/core/today";
import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import { Button } from "@dashboard/ui/components/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from "@dashboard/ui/components/dropdown-menu";
import { cn } from "@dashboard/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, Timer, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { formatDuration } from "#/lib/time";
import { workdayOn } from "../briefing";
import { freeBlocks } from "../free-time";
import { todayQueries, useScheduleTodayItem } from "../queries";
import { scheduledToday, timeBoxChoices } from "../time-box";

const time = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
});

/** "14:00–15:30" */
export const formatSlot = (start: Date, end: Date) =>
	`${time.format(start)}–${time.format(end)}`;

/**
 * Free blocks left today for `item`: meetings and the other items' time
 * boxes are busy (the item's own box isn't, so it can move within it).
 */
function useFreeBlocksFor(item: TodayItem) {
	const agenda = useQuery(todayQueries.agenda());
	const list = useQuery(todayQueries.list());
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const now = new Date();
	const workday = workdayOn(
		now,
		minutesOfDay(prefs.workdayStart),
		minutesOfDay(prefs.workdayEnd),
	);
	const others = scheduledToday(
		(list.data ?? []).filter((t) => t.id !== item.id),
		now,
	).map((s) => s.box);
	return {
		now,
		loading: agenda.isPending,
		free: freeBlocks(agenda.data?.items ?? [], workday, now, 30, others),
	};
}

/** Row action: plan an item into one of today's free blocks. */
export function TimeBoxMenu({ item }: { item: TodayItem }) {
	const schedule = useScheduleTodayItem();
	const { now, free, loading } = useFreeBlocksFor(item);
	const box = timeBoxOn(item, now);
	const choices = timeBoxChoices(free, now);
	const set = (at: Date, minutes: number) =>
		schedule.mutate({ id: item.id, box: { at, minutes } });
	const roundedNow = new Date(Math.ceil(now.getTime() / 300_000) * 300_000);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className={cn(
						"size-7",
						!box &&
							"opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100",
					)}
					title={box ? "Change time box" : "Plan a time for it"}
					aria-label={`Plan a time for "${item.title}"`}
				>
					<CalendarClock className={cn(box && "text-primary")} />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-56">
				<DropdownMenuLabel>
					{box
						? `Planned ${formatSlot(box.start, box.end)}`
						: "Plan it into your day"}
				</DropdownMenuLabel>
				<DropdownMenuSub>
					<DropdownMenuSubTrigger>
						<Timer /> Start now
					</DropdownMenuSubTrigger>
					<DropdownMenuSubContent>
						{[30, 60, 90].map((minutes) => (
							<DropdownMenuItem
								key={minutes}
								onSelect={() => set(roundedNow, minutes)}
							>
								{formatDuration(minutes)}
							</DropdownMenuItem>
						))}
					</DropdownMenuSubContent>
				</DropdownMenuSub>
				{choices.length > 0 && <DropdownMenuSeparator />}
				{choices.map((choice) => (
					<DropdownMenuSub key={choice.start.getTime()}>
						<DropdownMenuSubTrigger>
							<span className="tabular-nums">{time.format(choice.start)}</span>
							<span className="ml-auto pl-2 text-xs text-muted-foreground">
								{formatDuration(choice.block.minutes)} free
							</span>
						</DropdownMenuSubTrigger>
						<DropdownMenuSubContent>
							{choice.lengths.map((minutes) => (
								<DropdownMenuItem
									key={minutes}
									onSelect={() => set(choice.start, minutes)}
								>
									<span className="tabular-nums">
										{formatSlot(
											choice.start,
											new Date(choice.start.getTime() + minutes * 60_000),
										)}
									</span>
									<span className="ml-auto pl-2 text-xs text-muted-foreground">
										{formatDuration(minutes)}
									</span>
								</DropdownMenuItem>
							))}
						</DropdownMenuSubContent>
					</DropdownMenuSub>
				))}
				{!loading && choices.length === 0 && (
					<p className="px-2 py-1.5 text-xs text-muted-foreground">
						No free blocks left in your workday.
					</p>
				)}
				{box && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuItem
							onSelect={() => schedule.mutate({ id: item.id, box: null })}
						>
							<X /> Clear time
						</DropdownMenuItem>
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
