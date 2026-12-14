import type { TodayItem } from "@dashboard/core/today";
import { Button } from "@dashboard/ui/components/button";
import { Input } from "@dashboard/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
	CalendarDays,
	Check,
	CheckCheck,
	ListTodo,
	MoonStar,
	NotebookPen,
	Plus,
	Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { useItemClick } from "#/components/item-detail/item-detail-provider";
import {
	ITEM_KINDS,
	ItemIcon,
	type ItemKind,
} from "#/components/source-kit/item-icon";
import { QueryState } from "#/components/widget-kit/query-state";
import { ClockStatusStrip } from "#/features/today/components/clock-status";
import {
	todayQueries,
	useAddToToday,
	useRemoveFromToday,
	useSetTodayDone,
} from "#/features/today/queries";
import { WRAP_UP_MARK } from "#/features/today/wrap-up";
import { useMark, writeMark } from "#/lib/day-marks";
import { formatDuration, localDayKey } from "#/lib/time";
import { Card } from "../daily-review/review-card";
import { DoneTodayList } from "../today/done-today-list";

const time = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
});

const isItemKind = (kind: string): kind is ItemKind => kind in ITEM_KINDS;

/**
 * End of the day: what you got done, what's still open (finish it, drop it,
 * or let it carry over), and a look at tomorrow. Composes Today and
 * Activity, hence `app/`.
 */
export function WrapUpPage() {
	const list = useQuery(todayQueries.list());
	const tomorrow = new Date();
	tomorrow.setDate(tomorrow.getDate() + 1);
	tomorrow.setHours(0, 0, 0, 0);
	const tomorrowAgenda = useQuery(todayQueries.agenda(tomorrow));
	const today = localDayKey(Date.now());
	const wrapped = useMark(WRAP_UP_MARK) === today;

	const items = list.data ?? [];
	const open = items.filter((i) => !i.done);
	const ticked = items.filter((i) => i.done);
	const meetings = (tomorrowAgenda.data?.items ?? []).filter((e) => !e.allDay);
	const meetingMinutes = meetings.reduce(
		(sum, e) => sum + (Date.parse(e.end) - Date.parse(e.start)) / 60_000,
		0,
	);

	return (
		<div className="space-y-4">
			<div className="empty:hidden">
				<ClockStatusStrip />
			</div>

			<div className="grid items-start gap-4 xl:grid-cols-2">
				<Card
					title={`Done today${ticked.length > 0 ? ` · ${ticked.length} from your list` : ""}`}
					icon={CheckCheck}
				>
					<div className="space-y-3">
						{ticked.length > 0 && (
							<ul className="space-y-0.5">
								{ticked.map((item) => (
									<li
										key={item.id}
										className="flex items-center gap-2 px-1 py-1 text-sm text-muted-foreground"
									>
										<Check className="size-4 text-emerald-600" />
										<span className="truncate">{item.title}</span>
									</li>
								))}
							</ul>
						)}
						<DoneTodayList />
					</div>
				</Card>

				<div className="grid gap-4">
					<Card title="Still open" icon={ListTodo}>
						<QueryState
							query={list}
							isEmpty={() => open.length === 0}
							emptyMessage="Your list is clear. Nice."
						>
							{() => (
								<div className="space-y-2">
									<p className="text-xs text-muted-foreground">
										Unfinished items stay on your list tomorrow, without today's
										time. Tick off what's done and drop what no longer matters.
									</p>
									<ul className="divide-y divide-border">
										{open.map((item) => (
											<li key={item.id}>
												<OpenRow item={item} />
											</li>
										))}
									</ul>
								</div>
							)}
						</QueryState>
					</Card>

					<Card
						title="Tomorrow"
						icon={CalendarDays}
						action={
							tomorrowAgenda.data && meetings.length > 0 ? (
								<span className="text-xs text-muted-foreground">
									{meetings.length} meeting{meetings.length === 1 ? "" : "s"} ·{" "}
									{formatDuration(meetingMinutes)}
								</span>
							) : undefined
						}
					>
						<div className="space-y-3">
							<QueryState
								query={tomorrowAgenda}
								isEmpty={() => meetings.length === 0}
								emptyMessage="No meetings tomorrow."
							>
								{() => (
									<ol className="space-y-0.5">
										{meetings.map((event) => (
											<li
												key={event.id}
												className="flex items-center gap-3 px-1 py-1 text-sm"
											>
												<span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">
													{time.format(new Date(event.start))}
												</span>
												<ItemIcon
													source={event.source}
													kind={
														event.response === "needsAction"
															? "invitation"
															: "event"
													}
													className="size-6"
												/>
												<span className="truncate">{event.title}</span>
											</li>
										))}
									</ol>
								)}
							</QueryState>
							<AddForTomorrow />
						</div>
					</Card>
				</div>
			</div>

			<div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 shadow-xs">
				<MoonStar className="size-5 text-muted-foreground" />
				<p className="min-w-0 flex-1 text-sm">
					{wrapped
						? "Day wrapped up. See you tomorrow."
						: "All set? Finishing the wrap-up silences today's end-of-day reminder."}
				</p>
				{wrapped ? (
					<Button asChild variant="outline" size="sm">
						<Link to="/today">Back to Today</Link>
					</Button>
				) : (
					<Button size="sm" onClick={() => writeMark(WRAP_UP_MARK, today)}>
						<Check /> Finish wrap-up
					</Button>
				)}
			</div>
		</div>
	);
}

function OpenRow({ item }: { item: TodayItem }) {
	const setDone = useSetTodayDone();
	const remove = useRemoveFromToday();
	const ref = item.ref;
	const onClick = useItemClick({
		source: ref?.source ?? "",
		title: item.title,
		url: ref?.url ?? "",
		detailRef: ref?.detailRef,
	});
	return (
		<div className="flex items-center gap-2 px-1 py-2">
			{ref && isItemKind(ref.itemKind) ? (
				<ItemIcon source={ref.source} kind={ref.itemKind} />
			) : (
				<span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
					<NotebookPen className="size-4" />
				</span>
			)}
			{ref ? (
				<a
					href={ref.url}
					target="_blank"
					rel="noreferrer"
					onClick={onClick}
					className="min-w-0 flex-1 truncate text-sm text-inherit no-underline underline-offset-2 hover:underline"
				>
					{item.title}
				</a>
			) : (
				<span className="min-w-0 flex-1 truncate text-sm">{item.title}</span>
			)}
			<Button
				size="sm"
				variant="outline"
				className="h-7"
				onClick={() => setDone.mutate({ id: item.id, done: true })}
			>
				<Check /> Done
			</Button>
			<Button
				size="icon"
				variant="ghost"
				className="size-7"
				title="Drop it"
				aria-label={`Drop "${item.title}"`}
				onClick={() => remove.mutate(item.id)}
			>
				<Trash2 />
			</Button>
		</div>
	);
}

function AddForTomorrow() {
	const [title, setTitle] = useState("");
	const add = useAddToToday();
	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (!title.trim()) return;
		add.mutate({ kind: "note", title }, { onSuccess: () => setTitle("") });
	};
	return (
		<form onSubmit={submit} className="flex gap-2">
			<label htmlFor="wrap-up-add" className="sr-only">
				Note for tomorrow
			</label>
			<Input
				id="wrap-up-add"
				placeholder="First thing tomorrow…"
				value={title}
				onChange={(e) => setTitle(e.target.value)}
				autoComplete="off"
			/>
			<Button
				type="submit"
				size="sm"
				className="h-9"
				disabled={!title.trim() || add.isPending}
			>
				<Plus /> Add
			</Button>
		</form>
	);
}
