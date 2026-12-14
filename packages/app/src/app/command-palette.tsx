import type { AttentionItem } from "@dashboard/core/attention";
import type { CalendarEvent } from "@dashboard/core/calendar-event";
import { ALL_CONTEXTS_ID } from "@dashboard/core/context";
import { snoozeUntil } from "@dashboard/core/dismissal";
import { timeBoxOn } from "@dashboard/core/today";
import { minutesOfDay, preferences } from "@dashboard/platform/preferences";
import { expireCachedData } from "@dashboard/platform/services";
import { appearance } from "@dashboard/ui/appearance/appearance";
import { THEMES } from "@dashboard/ui/appearance/themes";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Command } from "cmdk";
import {
	AlarmClockOff,
	Bell,
	CalendarClock,
	CalendarPlus,
	CalendarRange,
	CircleCheck,
	Compass,
	History,
	Hourglass,
	Inbox,
	Layers,
	LayoutDashboard,
	Moon,
	MoonStar,
	NotebookPen,
	Palette,
	PlugZap,
	Radio,
	RefreshCw,
	Search,
	Settings2,
	Siren,
	Sparkles,
	Sun,
	TrendingUp,
	Video,
} from "lucide-react";
import {
	type ComponentType,
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import {
	type OpenableItem,
	useItemDetail,
} from "#/components/item-detail/item-detail-context";
import { ItemIcon } from "#/components/source-kit/item-icon";
import { useSources } from "#/components/source-kit/source-context";
import { KIND_FOR_REASON } from "#/features/attention/kinds";
import { useAttention, useDismissMany } from "#/features/attention/queries";
import {
	useContexts,
	useSwitchContext,
} from "#/features/contexts/use-contexts";
import { feedQueries } from "#/features/feed/queries";
import { releaseQueries } from "#/features/releases/queries";
import { parseCapture } from "#/features/today/capture";
import {
	todayQueries,
	useCaptureToToday,
	useSetTodayDone,
} from "#/features/today/queries";
import { waitingQueries } from "#/features/waiting/queries";
import { integrationManifests } from "#/integrations/registry";
import { integrationBackends } from "#/integrations/runtime-registry";
import { formatDuration } from "#/lib/time";
import { useNextUp } from "./next-up/use-next-up";

/**
 * ⌘K / Ctrl+K: jump to any page, search everything already loaded
 * (urgent items, My Work, Waiting, releases, your list) and run actions:
 * capture a (time-boxed) note, what to do next, join the next call, snooze
 * urgent items, tick off list items. Composition lives in `app/` because
 * it spans several features.
 */

const PaletteContext = createContext<() => void>(() => {});

/** Opens the palette, e.g. from the sidebar's search button. */
export const useOpenCommandPalette = () => useContext(PaletteContext);

const PAGES: {
	to: string;
	label: string;
	icon: ComponentType<{ className?: string }>;
}[] = [
	{ to: "/live", label: "Live stream", icon: Radio },
	{ to: "/today", label: "Today", icon: Sun },
	{ to: "/review", label: "Daily review (standup)", icon: History },
	{ to: "/review/week", label: "Weekly review", icon: CalendarRange },
	{ to: "/wrap-up", label: "Wrap up your day", icon: MoonStar },
	{ to: "/urgent", label: "Urgent", icon: Siren },
	{ to: "/waiting", label: "Waiting", icon: Hourglass },
	{ to: "/digest", label: "Digest", icon: Inbox },
	{ to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
	{ to: "/trends", label: "Trends", icon: TrendingUp },
	...integrationManifests
		.filter((m) => m.overview)
		.map((m) => ({ to: `/apps/${m.id}`, label: m.name, icon: m.icon })),
	{ to: "/settings/integrations", label: "Integrations", icon: PlugZap },
	{
		to: "/settings/preferences/general",
		label: "Preferences",
		icon: Settings2,
	},
	{
		to: "/settings/preferences/rules",
		label: "Preferences: Urgent & Waiting",
		icon: Bell,
	},
	{ to: "/settings/preferences/ai", label: "Preferences: AI", icon: Sparkles },
	...integrationBackends
		.filter((b) => b.settings?.length)
		.flatMap((b) => {
			const manifest = integrationManifests.find((m) => m.id === b.id);
			return manifest
				? [
						{
							to: `/settings/preferences/${b.id}`,
							label: `Preferences: ${manifest.name}`,
							icon: manifest.icon,
						},
					]
				: [];
		}),
];

const MAX_PER_GROUP = 50;

export function CommandPaletteProvider({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState(false);
	const openPalette = useCallback(() => setOpen(true), []);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
				event.preventDefault();
				setOpen((value) => !value);
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => document.removeEventListener("keydown", onKeyDown);
	}, []);

	return (
		<PaletteContext.Provider value={openPalette}>
			{children}
			<Command.Dialog
				open={open}
				onOpenChange={setOpen}
				label="Search"
				overlayClassName="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]"
				contentClassName="fixed top-[12vh] left-1/2 z-50 w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl"
			>
				{open && <PaletteContent close={() => setOpen(false)} />}
			</Command.Dialog>
		</PaletteContext.Provider>
	);
}

function PaletteContent({ close }: { close: () => void }) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { openItem, openExternal } = useItemDetail();
	const sources = useSources();
	// Usually already cached; only fetched here if the user never opened them.
	const urgent = useAttention();
	const feed = useQuery(feedQueries.all());
	const releases = useQuery(releaseQueries.all());
	const loading = urgent.isPending || feed.isPending || releases.isPending;
	const [search, setSearch] = useState("");
	const capture = useCaptureToToday();
	const setTodayDone = useSetTodayDone();
	const dismissMany = useDismissMany();
	const todayList = useQuery(todayQueries.list());
	const agenda = useQuery(todayQueries.agenda());
	const waiting = useQuery(waitingQueries.all());
	const { suggestions } = useNextUp();
	const now = new Date();
	const parsed = parseCapture(search, now);
	const joinable = joinableMeeting(agenda.data?.items ?? [], now);
	const urgentItems = urgent.data?.items ?? [];
	const urgentBySource = groupBySource(urgentItems);
	const snooze = (items: readonly AttentionItem[], option: "1h" | "tomorrow") =>
		dismissMany.mutate({
			items,
			until: snoozeUntil(
				option,
				new Date(),
				minutesOfDay(preferences.get().workdayStart),
			),
		});
	const oldestWaiting = [...(waiting.data?.items ?? [])].sort(
		(a, b) => Date.parse(a.since) - Date.parse(b.since),
	)[0];
	const { contexts, viewed: viewedContext } = useContexts();
	const switchContext = useSwitchContext();

	const run = (action: () => void) => {
		close();
		action();
	};
	const openLink = (url: string) => run(() => openExternal(url));
	/** Detail modal when the source has one, browser otherwise. */
	const openAny = (item: OpenableItem) =>
		run(() => {
			if (!openItem(item)) openExternal(item.url);
		});

	const nameOf = (source: string) => sources[source]?.name ?? source;
	const urgentUrls = useMemo(
		() => new Set(urgent.data?.items.map((i) => i.url)),
		[urgent.data],
	);

	return (
		<>
			<div className="flex items-center gap-2 border-b px-3">
				<Search className="size-4 shrink-0 text-muted-foreground" />
				<Command.Input
					autoFocus
					value={search}
					onValueChange={setSearch}
					placeholder="Search, run an action, or type a note (@14:00 to plan it)…"
					className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
				/>
				<kbd className="hidden rounded border px-1.5 text-[10px] text-muted-foreground sm:block">
					esc
				</kbd>
			</div>
			<Command.List className="max-h-[min(60vh,480px)] overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground">
				<Command.Empty className="py-8 text-center text-sm text-muted-foreground">
					{loading ? "Loading…" : "No results."}
				</Command.Empty>

				{search.trim() && (
					<Command.Group heading="Today">
						<PaletteItem
							value={`add to today ${search}`}
							forceMount
							onSelect={() => run(() => capture.mutate(search))}
						>
							<span className="grid size-7 place-items-center rounded-md bg-muted">
								{parsed.box ? (
									<CalendarClock className="size-4" />
								) : (
									<CalendarPlus className="size-4" />
								)}
							</span>
							<Label
								title={`Add “${parsed.title}” to Today`}
								detail={
									parsed.box
										? `Planned at ${clock.format(parsed.box.at)} for ${formatDuration(parsed.box.minutes)}`
										: "New note on your Today list · end with @14:00 45m to plan it"
								}
							/>
						</PaletteItem>
					</Command.Group>
				)}

				{suggestions.length > 0 && (
					<Command.Group heading="Up next">
						{suggestions.map((s) => (
							<PaletteItem
								key={s.id}
								value={`next up what should i do ${s.title} ${s.why}`}
								onSelect={() =>
									s.action
										? openLink(s.action.url)
										: s.open
											? openAny(s.open)
											: run(() => navigate({ to: "/today" }))
								}
							>
								<span className="grid size-7 place-items-center rounded-md bg-muted">
									<Compass className="size-4" />
								</span>
								<Label title={s.title} detail={s.why} />
							</PaletteItem>
						))}
					</Command.Group>
				)}

				<Command.Group heading="Actions">
					{joinable?.meetingUrl && (
						<PaletteItem
							value={`join meeting call ${joinable.title}`}
							onSelect={() => openLink(joinable.meetingUrl as string)}
						>
							<span className="grid size-7 place-items-center rounded-md bg-muted">
								<Video className="size-4" />
							</span>
							<Label
								title={`Join “${joinable.title}”`}
								detail={`${Date.parse(joinable.start) <= now.getTime() ? "On now" : "Starts"} at ${clock.format(new Date(joinable.start))}`}
							/>
						</PaletteItem>
					)}
					{urgentItems.length > 0 && (
						<>
							<PaletteItem
								value="snooze all urgent 1 hour hide"
								onSelect={() => run(() => snooze(urgentItems, "1h"))}
							>
								<span className="grid size-7 place-items-center rounded-md bg-muted">
									<AlarmClockOff className="size-4" />
								</span>
								<Label
									title="Snooze everything urgent for 1 hour"
									detail={`${urgentItems.length} item${urgentItems.length === 1 ? "" : "s"}; they come back on their own`}
								/>
							</PaletteItem>
							<PaletteItem
								value="snooze all urgent tomorrow morning"
								onSelect={() => run(() => snooze(urgentItems, "tomorrow"))}
							>
								<span className="grid size-7 place-items-center rounded-md bg-muted">
									<AlarmClockOff className="size-4" />
								</span>
								<Label
									title="Snooze everything urgent until tomorrow"
									detail="Back at the start of your next workday"
								/>
							</PaletteItem>
							{urgentBySource.length > 1 &&
								urgentBySource.map(([source, items]) => (
									<PaletteItem
										key={source}
										value={`snooze urgent ${nameOf(source)} 1 hour`}
										onSelect={() => run(() => snooze(items, "1h"))}
									>
										<span className="grid size-7 place-items-center rounded-md bg-muted">
											<AlarmClockOff className="size-4" />
										</span>
										<Label
											title={`Snooze ${nameOf(source)} for 1 hour`}
											detail={`${items.length} urgent item${items.length === 1 ? "" : "s"}`}
										/>
									</PaletteItem>
								))}
						</>
					)}
					{oldestWaiting && (
						<PaletteItem
							value={`waiting oldest follow up ${oldestWaiting.title}`}
							onSelect={() => openAny(oldestWaiting)}
						>
							<span className="grid size-7 place-items-center rounded-md bg-muted">
								<Hourglass className="size-4" />
							</span>
							<Label
								title={`Follow up: ${oldestWaiting.title}`}
								detail={`Oldest you're waiting on · ${oldestWaiting.label}`}
							/>
						</PaletteItem>
					)}
				</Command.Group>

				{search.trim() &&
					todayList.data &&
					todayList.data.some((t) => !t.done) && (
						<Command.Group heading="Your list">
							{todayList.data
								.filter((t) => !t.done)
								.map((item) => {
									const box = timeBoxOn(item, now);
									return (
										<PaletteItem
											key={item.id}
											value={`today list tick off done finish ${item.id} ${item.title}`}
											onSelect={() =>
												run(() =>
													setTodayDone.mutate({ id: item.id, done: true }),
												)
											}
										>
											<span className="grid size-7 place-items-center rounded-md bg-muted">
												<CircleCheck className="size-4" />
											</span>
											<Label
												title={`Tick off: ${item.title}`}
												detail={
													box
														? `Planned ${clock.format(box.start)}–${clock.format(box.end)}`
														: "On your Today list"
												}
											/>
										</PaletteItem>
									);
								})}
						</Command.Group>
					)}

				<Command.Group heading="Go to">
					{PAGES.map(({ to, label, icon: Icon }) => (
						<PaletteItem
							key={to}
							value={`page ${label}`}
							onSelect={() => run(() => navigate({ to }))}
						>
							<span className="grid size-7 place-items-center rounded-md bg-muted">
								<Icon className="size-4" />
							</span>
							{label}
						</PaletteItem>
					))}
					<PaletteItem
						value="action refresh reload all data"
						onSelect={() =>
							run(async () => {
								await expireCachedData();
								await queryClient.invalidateQueries();
							})
						}
					>
						<span className="grid size-7 place-items-center rounded-md bg-muted">
							<RefreshCw className="size-4" />
						</span>
						Refresh all data
					</PaletteItem>
				</Command.Group>

				{contexts.length > 1 && (
					<Command.Group heading="Context">
						{[...contexts, { id: ALL_CONTEXTS_ID, name: "All contexts" }]
							.filter((c) => c.id !== viewedContext.id)
							.map((context) => (
								<PaletteItem
									key={context.id}
									value={`context switch ${context.name}`}
									onSelect={() => run(() => switchContext(context.id))}
								>
									<span className="grid size-7 place-items-center rounded-md bg-muted">
										<Layers className="size-4" />
									</span>
									<Label
										title={`Switch to ${context.name}`}
										detail={`Currently ${viewedContext.name}`}
									/>
								</PaletteItem>
							))}
					</Command.Group>
				)}

				<Command.Group heading="Appearance">
					{THEMES.map((theme) => (
						<PaletteItem
							key={theme.id}
							value={`theme appearance ${theme.name} ${theme.description}`}
							onSelect={() => run(() => appearance.setTheme(theme.id))}
						>
							<span className="grid size-7 place-items-center rounded-md bg-muted">
								<Palette className="size-4" />
							</span>
							<Label
								title={`Theme: ${theme.name}`}
								detail={theme.description}
							/>
						</PaletteItem>
					))}
					<PaletteItem
						value="appearance dark light mode toggle"
						onSelect={() =>
							run(() =>
								appearance.setMode(
									document.documentElement.classList.contains("dark")
										? "light"
										: "dark",
								),
							)
						}
					>
						<span className="grid size-7 place-items-center rounded-md bg-muted">
							<Moon className="size-4" />
						</span>
						<Label
							title="Toggle dark mode"
							detail="Switch between light and dark"
						/>
					</PaletteItem>
				</Command.Group>

				{urgent.data && urgent.data.items.length > 0 && (
					<Command.Group heading="Urgent">
						{urgent.data.items.slice(0, MAX_PER_GROUP).map((item) => (
							<PaletteItem
								key={item.id}
								value={`urgent ${item.id} ${item.title} ${item.context ?? ""} ${nameOf(item.source)}`}
								onSelect={() => openAny(item)}
							>
								<ItemIcon
									source={item.source}
									kind={KIND_FOR_REASON[item.reason]}
								/>
								<Label
									title={item.title}
									detail={`${nameOf(item.source)} · ${item.label}`}
								/>
							</PaletteItem>
						))}
					</Command.Group>
				)}

				{feed.data && feed.data.items.length > 0 && (
					<Command.Group heading="My Work">
						{feed.data.items
							.filter((item) => !urgentUrls.has(item.url))
							.slice(0, MAX_PER_GROUP)
							.map((item) => (
								<PaletteItem
									key={item.id}
									value={`work ${item.id} ${item.title} ${item.context ?? ""} ${item.actor?.name ?? ""} ${nameOf(item.source)}`}
									onSelect={() => openAny(item)}
								>
									<ItemIcon source={item.source} kind={item.kind} />
									<Label
										title={item.title}
										detail={[nameOf(item.source), item.context]
											.filter(Boolean)
											.join(" · ")}
									/>
								</PaletteItem>
							))}
					</Command.Group>
				)}

				{waiting.data && waiting.data.items.length > 0 && (
					<Command.Group heading="Waiting">
						{waiting.data.items.slice(0, MAX_PER_GROUP).map((item) => (
							<PaletteItem
								key={item.id}
								value={`waiting ${item.id} ${item.title} ${item.context ?? ""} ${nameOf(item.source)}`}
								onSelect={() => openAny(item)}
							>
								<span className="grid size-7 place-items-center rounded-md bg-muted">
									<NotebookPen className="size-4" />
								</span>
								<Label
									title={item.title}
									detail={`${nameOf(item.source)} · ${item.label}`}
								/>
							</PaletteItem>
						))}
					</Command.Group>
				)}

				{releases.data && releases.data.items.length > 0 && (
					<Command.Group heading="Releases">
						{releases.data.items.slice(0, MAX_PER_GROUP).map((release) => (
							<PaletteItem
								key={release.id}
								value={`release ${release.id} ${release.name} ${release.project} ${nameOf(release.source)}`}
								onSelect={() => openLink(release.url)}
							>
								<ItemIcon source={release.source} kind="release" />
								<Label
									title={release.name}
									detail={`${nameOf(release.source)} · ${release.project}`}
								/>
							</PaletteItem>
						))}
					</Command.Group>
				)}
			</Command.List>
		</>
	);
}

const clock = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
});

/** A meeting with a call link that's on now or starts within 15 minutes. */
function joinableMeeting(
	agenda: readonly CalendarEvent[],
	now: Date,
): CalendarEvent | undefined {
	const t = now.getTime();
	return agenda
		.filter(
			(e) =>
				!e.allDay &&
				e.meetingUrl &&
				Date.parse(e.end) > t &&
				Date.parse(e.start) - t <= 15 * 60_000,
		)
		.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
}

/** Urgent items per source, busiest first. */
function groupBySource(
	items: readonly AttentionItem[],
): [string, AttentionItem[]][] {
	const groups = new Map<string, AttentionItem[]>();
	for (const item of items)
		groups.set(item.source, [...(groups.get(item.source) ?? []), item]);
	return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
}

function PaletteItem({
	value,
	onSelect,
	forceMount,
	children,
}: {
	value: string;
	onSelect: () => void;
	/** Show regardless of the search filter. */
	forceMount?: boolean;
	children: ReactNode;
}) {
	return (
		<Command.Item
			value={value}
			onSelect={onSelect}
			forceMount={forceMount}
			className="flex cursor-default items-center gap-3 rounded-md px-2 py-1.5 text-sm select-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
		>
			{children}
		</Command.Item>
	);
}

function Label({ title, detail }: { title: string; detail: string }) {
	return (
		<span className="min-w-0 flex-1">
			<span className="block truncate">{title}</span>
			<span className="block truncate text-xs text-muted-foreground">
				{detail}
			</span>
		</span>
	);
}
