import { cn } from "@dashboard/ui/lib/utils";
import {
	Bug,
	CalendarDays,
	ChartColumn,
	GitPullRequest,
	Hourglass,
	Inbox,
	LayoutDashboard,
	ListChecks,
	Mail,
	Radio,
	Search,
	Siren,
	SquareKanban,
	Sun,
} from "lucide-react";

/*
 * An illustrative mock of the app's Today page, drawn with the same design
 * tokens so it follows the theme picked on this page. Sample data only.
 */

const NAV = [
	{ icon: Sun, label: "Today", active: true },
	{ icon: ListChecks, label: "Daily review" },
	{ icon: Siren, label: "Urgent", count: 3 },
	{ icon: LayoutDashboard, label: "Dashboard" },
	{ icon: Radio, label: "Live" },
	{ icon: Hourglass, label: "Waiting" },
	{ icon: ChartColumn, label: "Insights" },
];

const TILES = [
	{ label: "Meetings", value: "4" },
	{ label: "Free time", value: "3h 20" },
	{ label: "Due", value: "2" },
	{ label: "Waiting", value: "5" },
];

const URGENT = [
	{
		icon: CalendarDays,
		title: "Sprint planning",
		meta: "Starts in 12 min",
		hot: true,
	},
	{
		icon: GitPullRequest,
		title: "Review requested: Fix rounding in cart totals",
		meta: "web #482 · 26h waiting",
		hot: true,
	},
	{
		icon: SquareKanban,
		title: "PAY-311 Refund webhook retries",
		meta: "Due today · High",
	},
	{
		icon: Bug,
		title: "TypeError in checkout/confirm",
		meta: "Escalating · 214 events",
	},
	{ icon: Mail, title: "Contract renewal: open questions", meta: "Important" },
];

const WEEK = [38, 52, 44, 70, 61, 34];

export function AppPreview({ className }: { className?: string }) {
	return (
		<div
			aria-hidden
			className={cn(
				"overflow-hidden rounded-2xl border bg-background text-left text-foreground shadow-2xl shadow-primary/10 select-none",
				className,
			)}
		>
			{/* Window chrome */}
			<div className="flex items-center gap-1.5 border-b bg-sidebar px-4 py-2.5">
				<span className="size-2.5 rounded-full bg-foreground/15" />
				<span className="size-2.5 rounded-full bg-foreground/15" />
				<span className="size-2.5 rounded-full bg-foreground/15" />
			</div>
			<div className="flex">
				<aside className="hidden w-44 shrink-0 flex-col gap-0.5 border-r bg-sidebar p-3 text-sidebar-foreground sm:flex">
					<div className="mb-3 flex items-center gap-2 px-2 text-sm font-semibold">
						<span className="grid size-6 place-items-center rounded-md bg-primary text-[10px] font-bold text-primary-foreground">
							P
						</span>
						Productivity
					</div>
					<div className="mb-2 flex items-center gap-2 rounded-md border bg-background/60 px-2 py-1 text-xs text-muted-foreground">
						<Search className="size-3.5" />
						Search
						<kbd className="ml-auto text-[9px]">⌘K</kbd>
					</div>
					<nav className="flex flex-col gap-0.5">
						{NAV.map(({ icon: Icon, label, active, count }) => (
							<a
								key={label}
								href="#top"
								tabIndex={-1}
								data-status={active ? "active" : undefined}
								className={cn(
									"flex items-center gap-2 rounded-md px-2 py-1.5 text-xs",
									active
										? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
										: "text-sidebar-foreground/75",
								)}
							>
								<Icon className="size-3.5" />
								{label}
								{count && (
									<span className="ml-auto rounded-full bg-destructive px-1.5 text-[9px] font-semibold text-white">
										{count}
									</span>
								)}
							</a>
						))}
					</nav>
				</aside>
				<div className="min-w-0 flex-1 p-4 sm:p-5">
					<p className="text-[11px] text-muted-foreground">
						Tuesday, 8 December
					</p>
					<p className="font-display text-lg font-semibold tracking-tight">
						Good morning
					</p>
					<div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
						{TILES.map((tile) => (
							<div
								key={tile.label}
								className="rounded-lg border bg-card p-2.5 shadow-xs"
							>
								<p className="text-[10px] text-muted-foreground">
									{tile.label}
								</p>
								<p className="mt-1 font-display text-xl font-semibold tabular-nums">
									{tile.value}
								</p>
							</div>
						))}
					</div>
					<div className="mt-3 grid gap-3 lg:grid-cols-[1fr_11rem]">
						<div className="rounded-lg border bg-card shadow-xs">
							<p className="flex items-center gap-1.5 border-b px-3 py-2 text-xs font-semibold">
								<Siren className="size-3.5 text-destructive dark:text-destructive-foreground" />
								Needs you
							</p>
							<ul className="divide-y">
								{URGENT.map(({ icon: Icon, title, meta, hot }) => (
									<li
										key={title}
										className="flex items-center gap-2.5 px-3 py-2"
									>
										<Icon className="size-3.5 shrink-0 text-muted-foreground" />
										<span className="min-w-0 flex-1">
											<span className="block truncate text-xs">{title}</span>
											<span
												className={cn(
													"block text-[10px]",
													hot
														? "text-destructive dark:text-destructive-foreground"
														: "text-muted-foreground",
												)}
											>
												{meta}
											</span>
										</span>
									</li>
								))}
							</ul>
						</div>
						<div className="hidden flex-col rounded-lg border bg-card p-3 shadow-xs lg:flex">
							<p className="text-xs font-semibold">PRs merged</p>
							<p className="text-[10px] text-muted-foreground">Last 6 weeks</p>
							<div className="mt-auto flex h-24 items-end gap-1.5 pt-3">
								{WEEK.map((value, i) => (
									<span
										// biome-ignore lint/suspicious/noArrayIndexKey: fixed sample data
										key={i}
										className="chart-bar flex-1 rounded-sm bg-primary"
										style={{ height: `${value}%` }}
									/>
								))}
							</div>
						</div>
					</div>
					<div className="mt-3 flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-[11px] text-muted-foreground">
						<Inbox className="size-3.5" />
						Quick capture: ⌃⌥Space from anywhere
					</div>
				</div>
			</div>
		</div>
	);
}
